import hashlib
import hmac
import re
import logging

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

PAYMENT_METHOD_TEXT = {
    'CASH': '💵 Paiement à la livraison',
    'ORANGE_MONEY': '📱 Orange Money',
    'WAVE': '📱 Wave',
    'MOBILE': '📱 Mobile Money',
    'CARD': '💳 Carte bancaire',
    'TRANSFER': '🏦 Virement',
}


def normalize_senegal_phone(phone):
    """Local 9-digit Senegal numbers (as stored on Order/Vendor) -> Sendmako's
    expected '221XXXXXXXXX' format (country code, no +). Returns None for
    anything that doesn't resolve to a plausible Senegalese number."""
    if not phone:
        return None
    digits = re.sub(r'\D', '', phone)
    if digits.startswith('00221'):
        digits = digits[2:]
    if len(digits) == 9:
        return f'221{digits}'
    if len(digits) == 12 and digits.startswith('221'):
        return digits
    return None


def local_from_sendmako(from_raw):
    """Mirror of normalize_senegal_phone, the other direction: an inbound
    webhook's 'from' ('221XXXXXXXXX', sometimes with a WhatsApp JID suffix
    like '@s.whatsapp.net') -> the local 9-digit format Vendor.whatsapp_number
    /Vendor.phone are stored in. Returns None if it doesn't resolve."""
    if not from_raw:
        return None
    digits = re.sub(r'\D', '', from_raw.split('@')[0])
    if len(digits) == 12 and digits.startswith('221'):
        return digits[3:]
    if len(digits) == 9:
        return digits
    return None


def verify_webhook_signature(raw_body: bytes, header: str) -> bool:
    """header: the 'X-Wasender-Signature' value, 'sha256=<hmac>' (Sendmako's
    dashboard names the header after "Wasender", not "Sendmako" — verified
    against the actual dashboard copy, not just the API docs)."""
    secret = settings.SENDMAKO_WEBHOOK_SECRET
    if not secret or not header:
        return False
    if isinstance(raw_body, str):
        raw_body = raw_body.encode()
    expected = "sha256=" + hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header)


def decrypt_media(media: dict) -> bytes | None:
    """POSTs a message.received webhook's `media` object to Sendmako's
    decrypt-media endpoint and returns the raw file bytes (audio/image/...),
    or None on failure."""
    api_key = settings.SENDMAKO_API_KEY
    if not api_key:
        return None
    try:
        response = requests.post(
            settings.SENDMAKO_DECRYPT_MEDIA_URL,
            json=media,
            headers={'Authorization': f'Bearer {api_key}'},
            timeout=20,
        )
        response.raise_for_status()
        return response.content
    except Exception as e:
        logger.error(f"Failed to decrypt Sendmako media: {e}")
        return None


def _shop_url(vendor):
    """Public storefront link for a vendor, in their chosen theme —
    appended to customer-facing order messages so buyers can check on the
    shop directly, whether the order came from the online store or the POS."""
    base = settings.FRONTEND_URL.rstrip("/")
    return f"{base}/boutiques/{vendor.slug}"


def _format_items(items):
    lines = []
    for item in items:
        variant_info = f" ({item.variant_details})" if item.variant_details else ""
        lines.append(
            f"  • {item.product_name}{variant_info}\n"
            f"    Qté: {item.quantity} × {_fcfa(item.unit_price)} FCFA"
        )
    return "\n".join(lines)


def _fcfa(amount):
    """1000 -> « 1 000 » (séparateur de milliers à la française)."""
    return f"{float(amount or 0):,.0f}".replace(",", "\u202f")


def _paid_online(order):
    from catalog.models import PaymentMethod, PaymentStatus
    return order.payment_method == PaymentMethod.WAVE and order.payment_status == PaymentStatus.PAID


def _vendor_products_total(order, vendor_id):
    from catalog.models import OrderStatus
    items = order.items.filter(product__vendor_id=vendor_id).exclude(status=OrderStatus.CANCELLED)
    return sum((i.line_total for i in items), 0)


def _cash_to_collect_line(order, delivery=None):
    """Ce que la cliente remet au livreur, en une ligne : la livraison seule
    si les produits sont payés sur Wave, produits + livraison sinon. Si la
    livraison est « à discuter », on le dit au lieu d'écrire 0 FCFA.

    Avec une livraison (une par boutique), seuls les produits de cette
    boutique et sa part des frais (Delivery.cod_amount) comptent : sur une
    commande à deux boutiques, chaque livreur n'encaisse que sa part."""
    tbd = getattr(order, "shipping_cost_tbd", False)
    if delivery is not None and delivery.vendor_id:
        shipping = delivery.cod_amount or 0
        products = 0 if _paid_online(order) else _vendor_products_total(order, delivery.vendor_id)
    else:
        shipping = order.shipping_cost or 0
        products = 0 if _paid_online(order) else (order.subtotal or 0)
    if tbd:
        if products:
            return f"{_fcfa(products)} FCFA pour les produits + les frais de livraison convenus avec le livreur"
        return "les frais de livraison convenus avec le livreur"
    total = products + shipping
    if not total:
        return ""
    if products and shipping:
        return f"{_fcfa(total)} FCFA ({_fcfa(products)} produits + {_fcfa(shipping)} livraison)"
    return f"{_fcfa(total)} FCFA"


def _record(to_raw, to, kind, text, ok, status, error, response):
    """Écrit le résultat d'un envoi dans les journaux et en base. Ne lève
    jamais : un souci d'enregistrement ne doit pas bloquer une commande."""
    if ok:
        logger.info("WhatsApp %s sent to %s", kind, to)
    else:
        logger.warning("WhatsApp %s NOT sent to %s: %s %s", kind, to or to_raw, error, (response or "")[:200])
    try:
        from django.db import transaction
        from catalog.models import WhatsAppOutboundMessage
        # Point de sauvegarde : si l'écriture du journal échoue alors qu'on est
        # dans la transaction d'une commande, seule cette écriture est annulée.
        with transaction.atomic():
            WhatsAppOutboundMessage.objects.create(
                to=to or "", to_raw=str(to_raw or "")[:40], kind=kind, text=text or "",
                ok=ok, http_status=status, error=(error or "")[:300], response=response or "",
            )
    except Exception:  # noqa: BLE001
        logger.exception("could not record WhatsApp send")
    return ok


ZAYAN_SUPPORT_PHONE = "781695704"
WAVE_MERCHANT_NAME = "ELJ Global Services"


def _order_vendors(order):
    from vendors.models import Vendor
    ids = order.items.values_list("product__vendor_id", flat=True).distinct()
    return list(Vendor.objects.filter(id__in=[v for v in ids if v]))


def _contact_line(order, vendor=None):
    """Qui contacter pour une question : le WhatsApp de la boutique (ou des
    boutiques), sinon Zayan. Le numéro qui envoie ces messages n'est lu par
    personne pour les clientes : on ne leur dit donc jamais d'y répondre."""
    vendors = [vendor] if vendor is not None else _order_vendors(order)
    contacts = [v for v in vendors if v.whatsapp_number or v.phone]
    if len(contacts) == 1:
        v = contacts[0]
        return f"Une question ? Écrivez à {v.name} : wa.me/{normalize_senegal_phone(v.whatsapp_number or v.phone)}"
    if contacts:
        lines = "\n".join(f"• {v.name} : wa.me/{normalize_senegal_phone(v.whatsapp_number or v.phone)}" for v in contacts)
        return f"Une question ? Écrivez à la boutique concernée :\n{lines}"
    return f"Une question ? Écrivez à Zayan : wa.me/221{ZAYAN_SUPPORT_PHONE}"


# Ce que le journal des envois garde à la place d'un secret (mot de passe temporaire).
SECRET_MASK = "•••••••• (masqué)"


class SendmakoService:
    """Sends transactional WhatsApp messages via Sendmako
    (https://sendmako.com/api/send-message)."""

    def __init__(self):
        self.api_key = settings.SENDMAKO_API_KEY
        self.api_url = settings.SENDMAKO_API_URL
        self.session_id = settings.SENDMAKO_SESSION_ID

    def _send(self, to_raw, text, secret=None):
        return self._post(to_raw, {'type': 'text', 'text': text}, kind="text",
                          logged_text=text, secret=secret)

    def _post(self, to_raw, body, *, kind, logged_text, secret=None):
        """Envoie à Sendmako et enregistre le résultat (WhatsAppOutboundMessage).
        Un 200 dont le corps signale un échec (« success: false », « error »)
        compte comme un échec : sinon un message refusé passait pour envoyé."""
        def record(to, ok, status, error, raw):
            fields = [logged_text, error, raw]
            if secret:
                # Le journal (lisible dans l'admin) ne garde jamais le secret,
                # même quand Sendmako renvoie le message dans sa réponse.
                fields = [f.replace(secret, SECRET_MASK) if f else f for f in fields]
            text, error, raw = fields
            return _record(to_raw, to, kind, text, ok, status, error, raw)

        to = normalize_senegal_phone(to_raw)
        if not self.api_key:
            return record(to, False, None, "clé Sendmako absente (SENDMAKO_API_KEY)", "")
        if not to:
            return record(None, False, None, f"numéro invalide « {to_raw} »", "")

        payload = {'to': to, **body}
        if self.session_id:
            payload['session_id'] = self.session_id
        try:
            response = requests.post(
                self.api_url,
                json=payload,
                headers={'Authorization': f'Bearer {self.api_key}'},
                timeout=10,
            )
        except Exception as e:  # noqa: BLE001
            return record(to, False, None, f"réseau : {e}", "")
        raw = getattr(response, "text", "")
        raw = raw[:1000] if isinstance(raw, str) else ""
        status = getattr(response, "status_code", None)
        if not isinstance(status, int):
            status = 200
        error = ""
        try:
            response.raise_for_status()
        except Exception as e:  # noqa: BLE001
            error = f"HTTP {status} {e}"[:300]
        if status >= 400 and not error:
            error = f"HTTP {status}"
        if not error:
            try:
                data = response.json()
            except Exception:  # noqa: BLE001
                data = None
            if isinstance(data, dict) and (data.get("success") is False or data.get("status") in ("error", "failed")
                                            or (data.get("error") and data.get("success") is not True)):
                error = str(data.get("message") or data.get("error") or "refusé par Sendmako")[:300]
        return record(to, not error, status, error, raw)

    def send_text(self, to_raw, text, *, secret=None):
        """Public entry point for freeform replies (the WhatsApp assistant) —
        _send is otherwise only called internally by the templated notify_*
        methods below.

        `secret` : partie du message, comme un mot de passe temporaire, que le
        journal des envois (WhatsAppOutboundMessage) masque partout : texte,
        réponse de Sendmako et erreur."""
        return self._send(to_raw, text, secret)

    def send_image(self, to_raw, image_url, caption=""):
        # Flat camelCase fields, not a nested "image" object — matches
        # Sendmako's actual SendMessageSerializer (messaging/serializers.py),
        # which differs from the nested shape their own public docs show.
        return self._post(to_raw, {'type': 'image', 'imageUrl': image_url, 'caption': caption},
                          kind="image", logged_text=f"{caption}\n{image_url}".strip())

    def notify_new_order_vendor(self, order, vendor):
        """Notifies a vendor about their own slice of a new online order —
        only their items and their portion of the total, mirroring
        VendorOrderSerializer's scoping."""
        if not vendor.whatsapp_number:
            return False

        items = [i for i in order.items.all() if i.product.vendor_id == vendor.id]
        if not items:
            return False
        vendor_total = sum((i.line_total for i in items), 0)
        payment_line = (
            "✅ Payé sur Wave — rien à encaisser sur les produits"
            if _paid_online(order)
            else f"💵 À encaisser à la livraison : {_fcfa(vendor_total)} FCFA de produits"
        )
        quartier = f"{order.shipping_quartier}, " if order.shipping_quartier else ""
        note_line = f"\n📝 Note du client : {order.notes.strip()[:300]}\n" if (order.notes or "").strip() else ""

        message = f"""🎉 *NOUVELLE COMMANDE*

📦 Commande: #{order.order_number}

👤 *Client*
{order.customer_name}
📞 {order.customer_phone}

🛍️ *Vos articles*
{_format_items(items)}

💰 *Montant*
Total: {_fcfa(vendor_total)} FCFA
{payment_line}

📍 *Livraison*
{quartier}{order.shipping_address}
{order.shipping_city}
{note_line}
---
Connectez-vous à votre espace vendeur pour traiter cette commande."""
        return self._send(vendor.whatsapp_number, message)

    def notify_new_order_client(self, order):
        """Order-confirmation message to the customer who just checked out."""
        if not order.customer_phone:
            return False

        from catalog.services.wave import checkout_amounts

        item_count = order.items.count()
        if order.shipping_cost_tbd:
            delivery_line = "🚚 Livraison : frais à convenir avec le livreur\n"
        elif order.shipping_cost and order.shipping_cost > 0:
            delivery_line = f"🚚 Livraison : {_fcfa(order.shipping_cost)} FCFA — à régler au livreur à la réception\n"
        else:
            delivery_line = ""
        if _paid_online(order):
            _fee, paid = checkout_amounts(order.subtotal or 0)
            amount_line = f"💰 Payé sur Wave : {_fcfa(paid)} FCFA ({_fcfa(order.subtotal)} produits + {_fcfa(_fee)} frais)"
        else:
            amount_line = f"💵 À payer à la livraison : {_fcfa(order.subtotal)} FCFA de produits"
        shop_links_line = self._shop_links_line(order)
        message = f"""✅ *Commande confirmée*

Merci {order.customer_name}, votre commande #{order.order_number} a bien été reçue !

🛍️ {item_count} article{'s' if item_count > 1 else ''}
{amount_line}
{delivery_line}
📍 Livraison
{order.shipping_address}
{order.shipping_city}
{shop_links_line}
Vous recevrez un message avec le contact du livreur dès qu'il est désigné. Merci de votre confiance !"""
        return self._send(order.customer_phone, message)

    def _shop_links_line(self, order):
        """One 'Suivez votre boutique' link per distinct vendor in the
        order, so the customer can check on the shop directly — same
        message whether the order came from the online store or the POS."""
        from vendors.models import Vendor

        vendor_ids = order.items.values_list('product__vendor_id', flat=True).distinct()
        vendors = list(Vendor.objects.filter(id__in=[v for v in vendor_ids if v]))
        if not vendors:
            return ""
        if len(vendors) == 1:
            return f"\n🏬 Suivez la boutique : {_shop_url(vendors[0])}\n"
        lines = "\n".join(f"🏬 {v.name} : {_shop_url(v)}" for v in vendors)
        return f"\n{lines}\n"

    def notify_subscription_active(self, payment):
        """Confirms a vendor's subscription payment and the new paid-through date."""
        vendor = payment.vendor
        to = vendor.whatsapp_number or vendor.phone
        if not to:
            return False
        try:
            plan_name = vendor.plan_config["name"]
        except Exception:  # noqa: BLE001
            plan_name = payment.plan
        until = payment.period_end.strftime("%d/%m/%Y") if payment.period_end else "—"
        message = f"""✅ *Abonnement {plan_name} actif*

Paiement de {_fcfa(payment.amount)} FCFA reçu.
Votre boutique reste active jusqu'au *{until}*.

Merci de faire partie de Zayan !"""
        return self._send(to, message)

    def notify_subscription_reminder(self, vendor, days_left, pay_url):
        to = vendor.whatsapp_number or vendor.phone
        if not to:
            return False
        try:
            plan_name = vendor.plan_config["name"]
        except Exception:  # noqa: BLE001
            plan_name = vendor.plan
        when = "aujourd'hui" if days_left <= 0 else f"dans {days_left} jour{'s' if days_left > 1 else ''}"
        message = f"""⏳ *Abonnement {plan_name}*

Votre accès expire {when}. Renouvelez pour garder votre boutique visible :
{pay_url}"""
        return self._send(to, message)

    def notify_trial_reminder(self, vendor, days_left, pay_url):
        """Trial (30 days of Dalincor) ends in `days_left` days."""
        to = vendor.whatsapp_number or vendor.phone
        if not to:
            return False
        when = "demain" if days_left <= 1 else f"dans {days_left} jours"
        message = f"""⏳ *Votre essai Dalincor se termine {when}*

Choisissez votre offre pour garder la caisse, votre équipe et vos 500 produits. Sans choix, votre boutique reste en ligne avec Jànq-bi, gratuite (5 % des ventes en ligne, 30 produits).
{pay_url}"""
        return self._send(to, message)

    def notify_moved_to_free_plan(self, vendor, pay_url, *, reason, suspended=0):
        """The shop moved to the free plan: trial over (reason="trial") or a
        paid plan not renewed (reason="lapsed"). It stays online."""
        to = vendor.whatsapp_number or vendor.phone
        if not to:
            return False
        what = "Votre essai Dalincor est terminé" if reason == "trial" else "Votre abonnement n'a pas été renouvelé"
        team = ""
        if suspended:
            who = "1 employé est suspendu" if suspended == 1 else f"{suspended} employés sont suspendus"
            team = f"\n{who} : ils retrouvent leur accès avec une offre qui compte assez de places."
        message = f"""ℹ️ *{what}*

Votre boutique reste en ligne avec Jànq-bi, l'offre gratuite : 5 % sur les ventes en ligne, 30 produits, sans caisse ni équipe. Vos données sont gardées.{team}
Choisissez une offre quand vous voulez :
{pay_url}"""
        return self._send(to, message)

    def notify_subscription_lapsed(self, vendor, pay_url):
        to = vendor.whatsapp_number or vendor.phone
        if not to:
            return False
        message = f"""🔴 *Abonnement expiré*

Votre boutique n'est plus visible par les acheteurs. Réactivez-la :
{pay_url}"""
        return self._send(to, message)

    def notify_vendor_paid(self, settlement):
        """Tells a vendor their Wave payout for an order went through."""
        vendor = settlement.vendor
        if not vendor.whatsapp_number:
            return False
        order = settlement.order
        message = f"""💰 *Paiement reçu*

Commande #{order.order_number}
Montant versé sur votre Wave : *{_fcfa(settlement.net_amount)} FCFA*
{f"Réf. transaction : {settlement.wave_payout_id}" if settlement.wave_payout_id else ""}

Pensez à préparer et livrer la commande si ce n'est pas encore fait. Merci !"""
        return self._send(vendor.whatsapp_number, message)

    def notify_customer_shop_paid(self, settlement):
        """Prévient la cliente que la boutique a reçu son paiement (versement
        Wave réussi). Rassurant : sur Wave, le paiement porte le nom du
        compte marchand de Zayan, pas celui de la boutique."""
        order = settlement.order
        if not order.customer_phone:
            return False
        vendor = settlement.vendor
        message = f"""✅ *Paiement transmis à la boutique*

{vendor.name} a bien reçu votre paiement de {_fcfa(settlement.gross_amount)} FCFA pour la commande #{order.order_number}.

Sur Wave, ce paiement apparaît au nom d'{WAVE_MERCHANT_NAME}, le compte de paiement de Zayan.
{_contact_line(order, vendor)}"""
        return self._send(order.customer_phone, message)

    def notify_order_cancelled(self, order, actor_role):
        """Tells the buyer their order was cancelled (by them, a vendor, or staff)."""
        if not order.customer_phone:
            return False
        by = {
            "BUYER": "à votre demande",
            "VENDOR": "par le vendeur",
            "STAFF": "par l'équipe Zayan",
        }.get(actor_role, "")
        refunded = order.refunds.exists()
        refund_line = (
            "\n💸 Le remboursement de vos produits a été initié sur Wave."
            if refunded else ""
        )
        message = f"""❌ *Commande annulée*

Votre commande #{order.order_number} a été annulée {by}.{refund_line}

{_contact_line(order)}"""
        return self._send(order.customer_phone, message)

    def notify_delivery_assigned(self, delivery):
        """Tells the buyer a courier is on the way."""
        order = delivery.order
        if not order.customer_phone:
            return False
        driver = delivery.driver
        who = f"\n🛵 Livreur : {driver.name} ({driver.phone})" if driver else ""
        cash = _cash_to_collect_line(order, delivery)
        cash_line = f"\n\n💵 À remettre au livreur : {cash}" if cash else "\n\n✅ Rien à payer à la réception."
        shop = f" ({delivery.vendor.name})" if delivery.vendor_id else ""
        message = f"""🛵 *Votre livreur*

Commande #{order.order_number}{shop}{who}{cash_line}"""
        return self._send(order.customer_phone, message)

    def notify_driver_assigned(self, delivery):
        """Prévient le livreur qu'une livraison lui est confiée (attribution
        manuelle ou automatique par quartier)."""
        driver = delivery.driver
        if not driver or not driver.phone:
            return False
        order = delivery.order
        cash = _cash_to_collect_line(order, delivery)
        note = (order.notes or "").strip()
        lines = [
            "🛵 *Nouvelle livraison*",
            "",
            f"Boutique : {delivery.vendor.name}" if delivery.vendor_id else "",
            f"Commande #{order.order_number}",
            "",
            f"👤 {order.customer_name} — 📞 {order.customer_phone}",
            f"📍 {order.shipping_quartier + ', ' if order.shipping_quartier else ''}{order.shipping_address}, {order.shipping_city}",
            f"📝 {note[:300]}" if note else None,
            f"💵 À encaisser : {cash or 'rien, déjà payé'}",
        ]
        message = "\n".join(l for l in lines if l is not None)
        return self._send(driver.phone, message)

    def notify_delivery_completed(self, delivery):
        order = delivery.order
        if not order.customer_phone:
            return False
        vendor = delivery.vendor if delivery.vendor_id else None
        what = f"Votre colis {vendor.name}" if vendor else "Votre commande"
        message = f"""📦 *Colis livré*

{what} (commande #{order.order_number}) a bien été livré. Merci de votre confiance !

Un souci avec votre colis ? Signalez-le dans les 48 h.
{_contact_line(order, vendor)}"""
        return self._send(order.customer_phone, message)

    def notify_claim_opened(self, claim):
        """Pings the ops number that a dispute was opened."""
        number = getattr(settings, "ZAYAN_OPS_MSISDN", None)
        if not number:
            return False
        order = claim.order
        message = f"""⚠️ *Litige ouvert*

Commande #{order.order_number}
Par : {claim.get_opened_by_role_display()}
Motif : {claim.get_reason_display()}
{claim.detail[:300] if claim.detail else ''}

À traiter dans /gestion/litiges."""
        return self._send(number, message)

    def notify_low_stock(self, vendor, variants):
        """One consolidated message per vendor listing every variant that's
        dropped below the low-stock threshold — not one message per item,
        which would spam a vendor with several items running low at once."""
        if not vendor.whatsapp_number:
            return False
        if not variants:
            return False

        lines = []
        for v in variants:
            label = v.product.name
            if v.attribute_summary():
                label += f" ({v.attribute_summary()})"
            elif v.size or v.color:
                label += f" ({', '.join(filter(None, [v.size, v.color]))})"
            lines.append(f"  • {label} — {v.stock} restant{'s' if v.stock > 1 else ''}")

        message = f"""⚠️ *Stock faible*

{len(variants)} produit{'s' if len(variants) > 1 else ''} bientôt épuisé{'s' if len(variants) > 1 else ''} :

{chr(10).join(lines)}

Pensez à réapprovisionner pour ne pas manquer de ventes."""
        return self._send(vendor.whatsapp_number, message)

    def notify_weekly_summary(self, vendor, stats):
        """Sunday-night digest so a vendor knows how their week went without
        opening the dashboard: revenue, order count, and top product."""
        to = vendor.whatsapp_number or vendor.phone
        if not to:
            return False

        top_line = (
            f"\n🏆 Meilleure vente : {stats['top_product']} ({stats['top_product_qty']} vendu{'s' if stats['top_product_qty'] > 1 else ''})"
            if stats.get('top_product') else ""
        )
        message = f"""📊 *Votre semaine sur Zayan*

💰 Chiffre d'affaires : {_fcfa(stats['revenue'])} FCFA
🛍️ Commandes : {stats['order_count']}{top_line}

Bonne semaine à venir !"""
        return self._send(to, message)

    def notify_receipt_to_vendor(self, order, vendor):
        """Same receipt as notify_receipt, but sent back to the VENDOR's own
        WhatsApp — for a sale registered through the WhatsApp assistant itself
        (no customer phone collected in that flow, so there's no one else to
        send it to; "print the receipt" there means give the vendor a copy
        they can act on)."""
        if not vendor.whatsapp_number:
            return False
        items = [i for i in order.items.all() if i.product.vendor_id == vendor.id]
        if not items:
            return False
        vendor_total = sum((i.line_total for i in items), 0)
        message = f"""🧾 *Reçu — vente enregistrée*

Commande {order.order_number}

{_format_items(items)}

*Total: {_fcfa(vendor_total)} FCFA*"""
        return self._send(vendor.whatsapp_number, message)

    def notify_receipt(self, order, vendor):
        """Sends a POS-style receipt (vendor's own items + total) to the
        customer, as an alternative/addition to the printed receipt."""
        if not order.customer_phone:
            return False

        items = [i for i in order.items.all() if i.product.vendor_id == vendor.id]
        if not items:
            return False
        vendor_total = sum((i.line_total for i in items), 0)

        message = f"""🧾 *Reçu — {vendor.name}*

Commande {order.order_number}

{_format_items(items)}

*Total: {_fcfa(vendor_total)} FCFA*

🏬 Suivez la boutique : {_shop_url(vendor)}

Merci de votre achat !"""
        return self._send(order.customer_phone, message)


whatsapp_service = SendmakoService()

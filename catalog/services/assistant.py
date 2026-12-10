"""The WhatsApp conversational assistant (phase 1: text only, French only —
see catalog/whatsapp_views.py for the inbound webhook that feeds this and
vendors/models.py WhatsAppConversation for the multi-turn slot state).

Flow: an inbound WhatsApp text from a known vendor number is handed to
`handle_message(vendor, phone, text)`, which runs one Claude tool-use turn.
Read-only tools (stock, sales, orders, product image) execute immediately.
Write tools (register_sale, add_product, add_gamme) never commit on the
first pass — they return a human-readable draft and stash the pending
action + slots on WhatsAppConversation; only an explicit "oui"/"confirme"
reply (routed as `confirm_pending_action`, itself a tool) actually writes.
This is the guardrail against a misheard quantity/price silently creating
bad data — see the phase-1 discussion in the project chat.
"""

import logging
import re
from datetime import timedelta

from django.conf import settings
from django.db.models import Q, Sum
from django.utils import timezone

from catalog.models import (
    Category,
    GammeDeProduit,
    Order,
    OrderChannel,
    OrderItem,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
    Product,
    ProductVariant,
    WhatsAppConversation,
)
from catalog.services.whatsapp import whatsapp_service
from vendors.entitlements import PlanLimitReached, check_limit, require_feature, used_count

logger = logging.getLogger(__name__)

_MAX_HISTORY = 12  # messages kept per conversation, oldest dropped first
LOW_STOCK_THRESHOLD = 5  # mirrors ProductViewSet.LOW_STOCK_THRESHOLD / check_low_stock.py

# Same "committed sale" rule as OrderViewSet.sales_summary()/mine() and
# send_weekly_digest.py — kept here as its own Q() since there's no shared
# helper for it anywhere else in the codebase either.
_COMMITTED_SALE_Q = (
    Q(order__payment_status=PaymentStatus.PAID)
    | Q(order__payment_method=PaymentMethod.CASH)
    | Q(order__channel=OrderChannel.POS)
)

# pos_sale only accepts this subset of PaymentMethod — mirror it here so the
# assistant never proposes a method the write path would reject.
_POS_PAYMENT_METHODS = {PaymentMethod.CASH, PaymentMethod.ORANGE_MONEY, PaymentMethod.WAVE}

_SYSTEM = """Tu es l'assistant WhatsApp d'un vendeur sur Zayan, une plateforme \
sénégalaise où les commerçants vendent en ligne et en boutique. Le vendeur t'écrit en français pour gérer sa \
boutique : consulter son stock, ses ventes, ses commandes, ou enregistrer une \
nouvelle vente/produit/gamme.

Règles :
- Réponds toujours en français, de façon brève et directe (c'est un message WhatsApp).
- Pour une question (stock, ventes, commandes, image produit), utilise l'outil \
correspondant et réponds avec son résultat.
- Pour une action d'écriture (nouvelle vente, nouveau produit, nouvelle gamme), \
si des informations manquent (produit, quantité, prix, mode de paiement, catégorie...), \
demande-les avant d'appeler l'outil — n'invente jamais une valeur non fournie.
- Si le produit existe en plusieurs variantes (couleur, taille…), l'outil te \
donne la liste : demande au vendeur laquelle, puis rappelle l'outil avec \
« variant ».
- Une fois toutes les informations réunies, appelle l'outil d'écriture : il ne \
va PAS enregistrer directement, il va préparer un récapitulatif que le vendeur \
doit confirmer. Présente ce récapitulatif et demande une confirmation claire \
("Répondez OUI pour confirmer").
- N'utilise jamais confirm_pending_action toi-même : c'est déclenché séparément \
quand le vendeur répond OUI/confirme à un récapitulatif que tu as déjà envoyé.
"""


def _find_product(vendor, query):
    """Loose match on name (or numeric position among the vendor's active
    products, since the user's examples say things like "produit 1 ou 2").

    A straight icontains isn't enough: the model paraphrases what the vendor
    said rather than quoting the catalog verbatim ("Gel de douche" for "Gel
    Douche Karité & Miel" — same product, different word order), so an exact
    substring match misses real hits. Falls back to word-overlap scoring:
    the product whose name shares the most query words wins, as long as it
    shares at least one non-trivial word."""
    qs = Product.objects.filter(vendor=vendor, is_active=True).order_by("-created_at")
    query = query.strip()
    if query.isdigit():
        idx = int(query) - 1
        items = list(qs[: idx + 1])
        return items[idx] if 0 <= idx < len(items) else None

    exact = qs.filter(name__icontains=query).first()
    if exact:
        return exact

    query_words = {w for w in query.lower().split() if len(w) > 2}
    if not query_words:
        return None
    best, best_score = None, 0
    for product in qs:
        name_words = {w for w in product.name.lower().split() if len(w) > 2}
        score = len(query_words & name_words)
        if score > best_score:
            best, best_score = product, score
    return best


# --- Tool implementations (read) --------------------------------------------

def _tool_get_stock_status(vendor, args):
    variants = list(
        ProductVariant.objects.filter(
            product__vendor=vendor, product__is_active=True, is_active=True,
            stock__gt=0, stock__lt=LOW_STOCK_THRESHOLD,
        ).select_related("product")
    )
    if not variants:
        return "Aucun produit en stock faible en ce moment."
    lines = []
    for v in variants:
        label = v.product.name
        if v.attribute_summary():
            label += f" ({v.attribute_summary()})"
        lines.append(f"- {label} : {v.stock} restant(s)")
    return "Stock faible :\n" + "\n".join(lines)

def _tool_get_daily_sales(vendor, args):
    today = timezone.localdate()
    items = OrderItem.objects.filter(
        product__vendor=vendor, order__created_at__date=today,
    ).filter(_COMMITTED_SALE_Q)
    revenue = items.aggregate(total=Sum("line_total"))["total"] or 0
    order_count = items.values("order_id").distinct().count()
    if order_count == 0:
        return "Aucune vente enregistrée aujourd'hui."
    return f"Aujourd'hui : {order_count} commande(s), {revenue:,.0f} FCFA de chiffre d'affaires.".replace(",", " ")

_COMMITTED_ORDER_Q = (
    Q(payment_status=PaymentStatus.PAID)
    | Q(payment_method=PaymentMethod.CASH)
    | Q(channel=OrderChannel.POS)
)


def _tool_list_undelivered_orders(vendor, args):
    orders = (
        Order.objects.filter(items__product__vendor=vendor)
        .filter(_COMMITTED_ORDER_Q)
        .exclude(items__status__in=[OrderStatus.DELIVERED, OrderStatus.CANCELLED])
        .distinct()
        .order_by("-created_at")[:15]
    )
    if not orders:
        return "Aucune commande non livrée."
    lines = [f"- #{o.order_number} · {o.customer_name} · {o.get_status_display()}" for o in orders]
    return f"{len(lines)} commande(s) non livrée(s) :\n" + "\n".join(lines)

def _tool_send_product_image(vendor, args):
    product = _find_product(vendor, args.get("product", ""))
    if not product:
        return f"Produit introuvable : « {args.get('product', '')} »."
    if not product.image:
        return f"« {product.name} » n'a pas encore de photo."
    image_url = product.image.url
    if not image_url.startswith("http"):
        # Product.image.url is a relative /media/... path — Sendmako needs a
        # publicly reachable absolute URL, which is the *backend's* own
        # address (SITE_URL), not the Next.js frontend's.
        image_url = f"{settings.SITE_URL.rstrip('/')}{image_url}"
    return {"_send_image": {"url": image_url, "caption": product.name}}


# --- Tool implementations (write — draft only, never commits directly) -----

def _plan_refusal(check):
    """Lance un contrôle de l'offre ; renvoie la phrase de refus, ou None.
    L'assistant répond poliment au lieu de remonter une erreur 403."""
    try:
        check()
    except PlanLimitReached as exc:
        return exc.detail["detail"]
    return None


def _pos_refusal(vendor):
    return _plan_refusal(lambda: require_feature(vendor, "pos"))


def _product_limit_refusal(vendor):
    return _plan_refusal(lambda: check_limit(vendor, "products", used_count(vendor, "products")))


def _variant_label(variant):
    """« Rouge » ou « Rouge, M » : les valeurs d'attribut, sans leur nom."""
    return ", ".join(v.value for v in variant.attribute_values.all()) or variant.sku or "standard"


def _pick_variant(product, query):
    """(variante, None) si une seule convient, sinon (None, question à poser).
    (None, None) pour un vrai produit sans variante (stock sur le produit)."""
    variants = list(product.variants.filter(is_active=True).prefetch_related("attribute_values"))
    if not variants:
        return None, None
    if len(variants) == 1:
        return variants[0], None
    query = (query or "").strip().lower()
    if query:
        matches = [
            v for v in variants
            if query in _variant_label(v).lower() or (v.sku or "").lower() == query
        ]
        if len(matches) == 1:
            return matches[0], None
    choices = ", ".join(f"{_variant_label(v)} (stock {v.stock})" for v in variants)
    return None, f"« {product.name} » existe en plusieurs variantes : {choices}. Laquelle ?"


def _stock_refusal(product, variant, quantity):
    """Même règle que la caisse (OrderViewSet.pos_sale) : pas de vente
    au-delà du stock disponible."""
    available = variant.stock if variant else product.stock
    if available < quantity:
        return f"Stock insuffisant pour « {product.name} » : disponible {available}."
    return None


def _tool_register_sale(vendor, args):
    refusal = _pos_refusal(vendor)
    if refusal:
        return refusal
    product = _find_product(vendor, args.get("product", ""))
    if not product:
        return f"Produit introuvable : « {args.get('product', '')} ». Quel est le nom exact ?"
    quantity = args.get("quantity")
    payment_method = (args.get("payment_method") or "").upper()
    if payment_method not in _POS_PAYMENT_METHODS:
        return "Mode de paiement invalide. Précisez : espèces, Orange Money ou Wave."
    if not quantity or int(quantity) < 1:
        return "Quelle quantité souhaitez-vous enregistrer ?"
    quantity = int(quantity)
    variant, question = _pick_variant(product, args.get("variant"))
    if question:
        return question
    refusal = _stock_refusal(product, variant, quantity)
    if refusal:
        return refusal
    price = args.get("price")
    if not price:
        price = variant.selling_price if variant else product.min_price
        if not price:
            return f"Quel est le prix unitaire de « {product.name} » ?"

    name = product.name
    slots = {
        "product_id": str(product.id), "product_name": name,
        "quantity": quantity, "price": str(price), "payment_method": payment_method,
    }
    if variant:
        slots["variant_id"] = str(variant.id)
        if product.variants.filter(is_active=True).count() > 1:
            name = f"{product.name} ({_variant_label(variant)})"
    method_label = dict(PaymentMethod.choices).get(payment_method, payment_method)
    total = quantity * float(price)
    draft = (
        f"Récapitulatif de la vente :\n"
        f"- {name} x{quantity} à {float(price):,.0f} FCFA\n"
        f"- Paiement : {method_label}\n"
        f"- Total : {total:,.0f} FCFA\n\n"
        f"Répondez OUI pour confirmer et imprimer le reçu."
    ).replace(",", " ")
    return {"_pending": {"action": "register_sale", "slots": slots, "draft": draft}}

def _tool_add_product(vendor, args):
    refusal = _product_limit_refusal(vendor)
    if refusal:
        return refusal
    name = (args.get("name") or "").strip()
    category_name = (args.get("category") or "").strip()
    price = args.get("price")
    if not name:
        return "Quel est le nom du produit ?"
    if not category_name:
        return "Dans quelle catégorie classer ce produit ?"
    category = Category.objects.filter(name__icontains=category_name, is_active=True).first()
    if not category:
        names = ", ".join(Category.objects.filter(is_active=True).values_list("name", flat=True)[:15])
        return f"Catégorie introuvable : « {category_name} ». Catégories disponibles : {names}."
    if not price:
        return f"Quel est le prix de « {name} » ?"

    slots = {
        "name": name, "category_id": str(category.id), "category_name": category.name,
        "price": str(price), "description": args.get("description") or name,
        "stock": int(args.get("stock") or 0),
    }
    draft = (
        f"Récapitulatif du produit :\n"
        f"- Nom : {name}\n- Catégorie : {category.name}\n"
        f"- Prix : {float(price):,.0f} FCFA\n- Stock initial : {slots['stock']}\n\n"
        f"Répondez OUI pour confirmer et créer le produit."
    ).replace(",", " ")
    return {"_pending": {"action": "add_product", "slots": slots, "draft": draft}}

def _tool_add_gamme(vendor, args):
    name = (args.get("name") or "").strip()
    price = args.get("price")
    product_names = args.get("products") or []
    if not name:
        return "Quel est le nom de cette gamme ?"
    if not price:
        return "Quel est le prix de la gamme ?"
    if not product_names:
        return "Quels produits composent cette gamme ?"

    matched, missing = [], []
    for pname in product_names:
        product = _find_product(vendor, pname)
        (matched if product else missing).append(product or pname)
    if missing:
        return f"Produit(s) introuvable(s) : {', '.join(missing)}. Vérifiez le nom exact."

    slots = {
        "name": name, "price": str(price),
        "product_ids": [str(p.id) for p in matched],
        "product_names": [p.name for p in matched],
    }
    draft = (
        f"Récapitulatif de la gamme :\n- Nom : {name}\n"
        f"- Produits : {', '.join(slots['product_names'])}\n"
        f"- Prix : {float(price):,.0f} FCFA\n\n"
        f"Répondez OUI pour confirmer et créer la gamme."
    ).replace(",", " ")
    return {"_pending": {"action": "add_gamme", "slots": slots, "draft": draft}}


# --- Commit-on-confirm handlers (called from handle_message, not by Claude) -

def _commit_register_sale(vendor, slots):
    from catalog.services import commission

    refusal = _pos_refusal(vendor)
    if refusal:
        return refusal
    product = Product.objects.filter(id=slots["product_id"], vendor=vendor).first()
    if not product:
        return "Le produit n'existe plus, vente annulée."
    # Mirrors OrderViewSet.pos_sale's dual path: deduct from the variant if
    # the product has one (the normal case — make_product-style catalog
    # entries keep stock on the variant, not Product.stock), else fall back
    # to the product's own stock field for a true variant-less Simple Product.
    # La variante vient du récapitulatif ; les anciens récapitulatifs (sans
    # variant_id) prennent la première variante active.
    variants = product.variants.filter(is_active=True)
    variant = (
        variants.filter(id=slots["variant_id"]).first() if slots.get("variant_id")
        else variants.first()
    )
    if slots.get("variant_id") and not variant:
        return "Cette variante n’existe plus, vente annulée."
    # Le stock a pu bouger entre le récapitulatif et le OUI.
    refusal = _stock_refusal(product, variant, slots["quantity"])
    if refusal:
        return f"{refusal} Vente annulée."

    order = Order.objects.create(
        channel=OrderChannel.POS,
        payment_status=PaymentStatus.PAID,
        status=OrderStatus.DELIVERED,
        payment_method=slots["payment_method"],
        customer_name="Client au comptoir",
        customer_phone="",
        shipping_address="Vente en magasin",
        shipping_city=vendor.name,
    )
    OrderItem.objects.create(
        order=order, product=product, variant=variant, unit_price=slots["price"],
        quantity=slots["quantity"], status=OrderStatus.DELIVERED, stock_deducted=True,
    )
    if variant:
        variant.stock = max(0, variant.stock - slots["quantity"])
        variant.save(update_fields=["stock"])
    else:
        product.stock = max(0, product.stock - slots["quantity"])
        product.save(update_fields=["stock"])
    order.subtotal = order.total = slots["quantity"] * float(slots["price"])
    order.save(update_fields=["subtotal", "total"])
    try:
        commission.record_pos_commission(order)
    except Exception:  # noqa: BLE001 — best-effort, mirrors OrderViewSet.pos_sale
        logger.exception("record_pos_commission failed for WhatsApp sale %s", order.order_number)
    try:
        whatsapp_service.notify_receipt_to_vendor(order, vendor)
    except Exception:  # noqa: BLE001
        logger.exception("notify_receipt_to_vendor failed for WhatsApp sale %s", order.order_number)
    return f"Vente enregistrée (commande #{order.order_number})."

def _commit_add_product(vendor, slots):
    refusal = _product_limit_refusal(vendor)
    if refusal:
        return refusal
    category = Category.objects.filter(id=slots["category_id"]).first()
    if not category:
        return "La catégorie n'existe plus, création annulée."
    product = Product.objects.create(
        name=slots["name"], description=slots["description"], category=category,
        vendor=vendor, stock=slots["stock"],
    )
    ProductVariant.objects.create(product=product, price=slots["price"], stock=slots["stock"])
    return f"Produit « {product.name} » créé."

def _commit_add_gamme(vendor, slots):
    products = Product.objects.filter(id__in=slots["product_ids"], vendor=vendor)
    if not products:
        return "Les produits n'existent plus, création annulée."
    gamme = GammeDeProduit.objects.create(name=slots["name"], price=slots["price"], vendor=vendor)
    gamme.products.set(products)
    return f"Gamme « {gamme.name} » créée avec {products.count()} produit(s)."

_COMMIT_HANDLERS = {
    "register_sale": _commit_register_sale,
    "add_product": _commit_add_product,
    "add_gamme": _commit_add_gamme,
}

_TOOLS = [
    {
        "name": "get_stock_status",
        "description": "Liste les produits dont le stock est faible (moins de 5 unités).",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "get_daily_sales",
        "description": "Donne le chiffre d'affaires et le nombre de commandes du jour.",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "list_undelivered_orders",
        "description": "Liste les commandes du vendeur qui ne sont pas encore livrées.",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "send_product_image",
        "description": "Envoie la photo d'un produit au vendeur, par nom ou par position (ex: \"produit 1\").",
        "input_schema": {
            "type": "object",
            "properties": {"product": {"type": "string"}},
            "required": ["product"],
        },
    },
    {
        "name": "register_sale",
        "description": (
            "Prépare l'enregistrement d'une nouvelle vente (ne l'enregistre pas "
            "encore — retourne un récapitulatif à confirmer). Appeler seulement "
            "quand produit, quantité et mode de paiement sont connus."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "product": {"type": "string"},
                "quantity": {"type": "integer"},
                "variant": {
                    "type": "string",
                    "description": "Variante choisie (couleur, taille…), quand le produit en a plusieurs",
                },
                "payment_method": {"type": "string", "enum": ["CASH", "ORANGE_MONEY", "WAVE"]},
                "price": {"type": "number", "description": "Prix unitaire, si différent du prix catalogue"},
            },
            "required": ["product", "quantity", "payment_method"],
        },
    },
    {
        "name": "add_product",
        "description": (
            "Prépare la création d'un nouveau produit (retourne un récapitulatif "
            "à confirmer). Appeler quand nom, catégorie et prix sont connus."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "name": {"type": "string"},
                "category": {"type": "string"},
                "price": {"type": "number"},
                "stock": {"type": "integer"},
                "description": {"type": "string"},
            },
            "required": ["name", "category", "price"],
        },
    },
    {
        "name": "add_gamme",
        "description": (
            "Prépare la création d'une nouvelle gamme de produits (retourne un "
            "récapitulatif à confirmer). Appeler quand nom, prix et produits sont connus."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "name": {"type": "string"},
                "price": {"type": "number"},
                "products": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["name", "price", "products"],
        },
    },
]

_TOOL_IMPL = {
    "get_stock_status": _tool_get_stock_status,
    "get_daily_sales": _tool_get_daily_sales,
    "list_undelivered_orders": _tool_list_undelivered_orders,
    "send_product_image": _tool_send_product_image,
    "register_sale": _tool_register_sale,
    "add_product": _tool_add_product,
    "add_gamme": _tool_add_gamme,
}

_CONFIRM_WORDS = {"oui", "confirme", "confirmer", "confirmé", "ok", "okay", "d'accord", "yes", "valide", "waaw"}
_CANCEL_WORDS = {"non", "annule", "annuler", "annulé", "stop", "no", "déedéet", "deedeet"}
# Mots qui accompagnent un oui/non sans rien changer : « Oui je confirme »,
# « Non merci ». Tout autre mot (« oui mais 2 ») rend la réponse ambiguë.
_COURTESY_WORDS = {"je", "merci", "c'est", "bon", "bien", "svp", "stp", "parfait", "vas-y", "allez"}
_PENDING_TTL = timedelta(minutes=30)
_EMPTY_ANSWER = "Je n’ai pas pu traiter cette demande. Pouvez-vous la reformuler ?"


def _decision(text):
    """« confirm », « cancel » ou None (réponse ambiguë)."""
    words = re.findall(r"[\w'-]+", text.lower().replace("’", "'"))
    if not words or any(w not in _CONFIRM_WORDS | _CANCEL_WORDS | _COURTESY_WORDS for w in words):
        return None
    has_yes = any(w in _CONFIRM_WORDS for w in words)
    has_no = any(w in _CANCEL_WORDS for w in words)
    if has_yes == has_no:
        return None
    return "confirm" if has_yes else "cancel"


def _reply(vendor, phone, text):
    whatsapp_service.send_text(phone, text)


def handle_message(vendor, phone, text):
    """Entry point called by the webhook view for one inbound text message
    (already transcribed, if it came in as voice — see whatsapp_views.py)."""
    convo, _ = WhatsAppConversation.objects.get_or_create(vendor=vendor, phone=phone)

    decision = _decision(text)
    if convo.pending_action and timezone.now() - convo.updated_at > _PENDING_TTL:
        # Récapitulatif oublié : un OUI tardif ne doit pas enregistrer une
        # vente que le vendeur ne se rappelle plus avoir dictée.
        convo.reset_pending()
        if decision:
            _reply(vendor, phone, "Ce récapitulatif a expiré (plus de 30 minutes). Renvoyez votre demande.")
            return
    if convo.pending_action:
        if decision == "confirm":
            handler = _COMMIT_HANDLERS.get(convo.pending_action)
            result = handler(vendor, convo.slots) if handler else "Action inconnue, annulée."
            convo.reset_pending()
            _reply(vendor, phone, result)
            return
        if decision == "cancel":
            convo.reset_pending()
            _reply(vendor, phone, "Action annulée.")
            return
        # Anything else while a confirmation is pending: nudge rather than
        # silently dropping into a fresh Claude turn that might reinterpret
        # a stale draft.
        _reply(vendor, phone, "Répondez OUI pour confirmer ou NON pour annuler l'action en cours.")
        return

    history = convo.history or []
    history.append({"role": "user", "content": text})

    from catalog.services.llm_provider import ProviderUnavailable, get_client

    try:
        client = get_client()
    except ProviderUnavailable:
        logger.exception("No LLM provider available for WhatsApp assistant")
        _reply(vendor, phone, "Assistant indisponible pour le moment.")
        return

    messages = list(history)
    turn = None
    draft = None  # récapitulatif préparé pendant ce tour, à montrer quoi qu'il arrive

    try:
        for _ in range(4):  # bounded tool-use loop: read tools may chain, but never runaway
            turn = client.run_turn(system=_SYSTEM, tools=_TOOLS, messages=messages)
            if turn.stop_reason != "tool_use":
                break
            messages.append(client.assistant_message(turn.content))
            tool_results = []
            for block in turn.content:
                if block.type != "tool_use":
                    continue
                impl = _TOOL_IMPL.get(block.name)
                output = impl(vendor, block.input) if impl else f"Outil inconnu : {block.name}"

                if isinstance(output, dict) and "_pending" in output:
                    pending = output["_pending"]
                    convo.pending_action = pending["action"]
                    convo.slots = pending["slots"]
                    convo.save(update_fields=["pending_action", "slots", "updated_at"])
                    output = draft = pending["draft"]
                elif isinstance(output, dict) and "_send_image" in output:
                    img = output["_send_image"]
                    sent = whatsapp_service.send_image(phone, img["url"], img.get("caption", ""))
                    output = (
                        f"Photo de « {img.get('caption', '')} » envoyée." if sent
                        else f"Échec de l'envoi de la photo de « {img.get('caption', '')} »."
                    )

                tool_results.append({
                    "type": "tool_result", "tool_use_id": block.id,
                    "_tool_name": block.name, "content": str(output),
                })
            messages.append({"role": "user", "content": tool_results})
    except Exception:
        logger.exception("WhatsApp assistant turn failed for vendor %s", vendor.id)
        _reply(vendor, phone, "Une erreur est survenue, réessayez dans un instant.")
        return

    final_text = "".join(
        getattr(b, "text", "") for b in turn.content if getattr(b, "type", None) == "text"
    ).strip()
    if not final_text:
        logger.warning(
            "WhatsApp assistant: no text for vendor %s (stop_reason=%s)", vendor.id, turn.stop_reason,
        )
        if not draft:
            _reply(vendor, phone, _EMPTY_ANSWER)
            return
        final_text = draft
    _reply(vendor, phone, final_text)
    history.append({"role": "assistant", "content": final_text})

    convo.history = history[-_MAX_HISTORY:]
    convo.save(update_fields=["history", "updated_at"])

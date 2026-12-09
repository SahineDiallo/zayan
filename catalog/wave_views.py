"""Wave escrow endpoints — buyer pays Zayan (checkout), Wave notifies us (webhook).

  POST /api/checkout/wave/            body {"order_number": "...", "boutique": "<slug>"?}  -> {"wave_launch_url": ...}
  GET  /api/checkout/wave/<order_number>/   -> {"payment_status", "status", "wave_launch_url"}
  POST /api/webhooks/wave/           Wave -> us
"""

import json
import logging
import threading

from django.conf import settings
from django.db import transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from catalog.services.vendor_notifications import notify_new_order

from catalog.models import Order, OrderStatus, PaymentStatus, WaveWebhookEvent
from catalog.services import delivery, inventory, settlement, wave
from catalog.services.whatsapp import whatsapp_service
from vendors.models import Vendor

logger = logging.getLogger(__name__)


def _frontend_url(path):
    return f"{settings.FRONTEND_URL.rstrip('/')}{path}"


def _return_site(order, shop_slug):
    """Chemin du site où Wave ramène le client après le paiement.

    Commande passée dans le site d'une boutique ({slug}.zayan-sn.com) : le
    frontend envoie le slug de la boutique, et le client revient dans ce site
    si toute la commande est bien chez elle. Le chemin /boutiques/{slug} du
    site principal mène au sous-domaine (redirection du frontend, voir
    frontend/src/proxy.ts) ou y sert le site de la boutique, selon que les
    sous-domaines sont en service : rien à configurer ici. Le slug ne sert
    qu'à choisir parmi les boutiques de la commande, jamais à composer une
    adresse quelconque. Sinon : la marketplace.
    """
    if not isinstance(shop_slug, str) or not shop_slug:
        return ""
    order_shops = set(order.items.values_list("product__vendor__slug", flat=True))
    return f"/boutiques/{shop_slug}" if order_shops == {shop_slug} else ""


def _fire_async(fn, *args):
    threading.Thread(target=_safe, args=(fn, *args), daemon=True).start()


def _safe(fn, *args):
    try:
        fn(*args)
    except Exception:  # noqa: BLE001 - best-effort notifications
        logger.exception("async task %s failed", getattr(fn, "__name__", fn))


def _notify_paid(order_id):
    order = Order.objects.get(id=order_id)
    vendor_ids = order.items.values_list("product__vendor_id", flat=True).distinct()
    for vendor in Vendor.objects.filter(id__in=[v for v in vendor_ids if v]):
        notify_new_order(order, vendor)  # avant le WhatsApp, qui peut échouer
        whatsapp_service.notify_new_order_vendor(order, vendor)
    whatsapp_service.notify_new_order_client(order)


# --- Checkout -----------------------------------------------------------------

@api_view(["POST"])
@permission_classes([AllowAny])
def create_wave_checkout(request):
    order_number = (request.data or {}).get("order_number")
    if not order_number:
        return Response({"error": "order_number requis"}, status=400)

    try:
        order = Order.objects.get(order_number=order_number)
    except Order.DoesNotExist:
        return Response({"error": "Commande introuvable"}, status=404)

    if order.payment_status == PaymentStatus.PAID:
        return Response({"error": "Cette commande est déjà payée", "payment_status": "PAID"}, status=409)

    # Reuse a still-open session rather than spawning duplicates on a retry.
    if order.wave_checkout_session_id:
        try:
            existing = wave.get_checkout_session(order.wave_checkout_session_id)
            if existing.get("checkout_status") == "open":
                return Response({"wave_launch_url": existing["wave_launch_url"]})
        except wave.WaveError:
            pass

    site = _return_site(order, request.data.get("boutique"))
    success_url = _frontend_url(f"{site}/commande/succes?order_number={order.order_number}&wave=ok")
    error_url = _frontend_url(f"{site}/commande/succes?order_number={order.order_number}&wave=err")

    # Online payment covers the products only. Delivery is paid in cash to the
    # courier on hand-off, so it's shown at checkout but never charged here.
    #
    # The customer pays subtotal + WAVE_PAYOUT_FEE_RATE on top (default 1%) —
    # Wave deducts its own transfer fee when Zayan pays the vendor out
    # (catalog.services.settlement.execute_settlement -> wave.create_payout),
    # and that fee must land on the customer, not silently erode what the
    # vendor is owed or Zayan's own wallet. The vendor's payout itself stays
    # the FULL subtotal (settlement.py's net_amount is untouched) — this
    # buffer only changes what the customer is charged at checkout.
    _fee, charge_amount = wave.checkout_amounts(order.subtotal)
    try:
        session = wave.create_checkout_session(
            amount=charge_amount,
            client_reference=order.order_number,
            success_url=success_url,
            error_url=error_url,
        )
    except wave.WaveError as e:
        logger.error("Wave checkout create failed for %s: %s", order.order_number, e)
        return Response({"error": "Impossible de démarrer le paiement Wave. Réessayez."}, status=502)

    order.wave_checkout_session_id = session["id"]
    order.wave_launch_url = session.get("wave_launch_url", "")
    when_expires = session.get("when_expires")
    if when_expires:
        order.wave_checkout_expires_at = timezone.datetime.fromisoformat(when_expires.replace("Z", "+00:00"))
    order.save(update_fields=[
        "wave_checkout_session_id", "wave_launch_url", "wave_checkout_expires_at", "updated_at",
    ])
    return Response({"wave_launch_url": order.wave_launch_url})


@api_view(["GET"])
@permission_classes([AllowAny])
def wave_checkout_status(request, order_number):
    """Reconcile from Wave on the return page, covering a lost/late webhook."""
    try:
        order = Order.objects.get(order_number=order_number)
    except Order.DoesNotExist:
        return Response({"error": "Commande introuvable"}, status=404)

    if order.payment_status != PaymentStatus.PAID and order.wave_checkout_session_id:
        try:
            session = wave.get_checkout_session(order.wave_checkout_session_id)
            _apply_checkout_result(order, session, source="reconcile")
        except wave.WaveError as e:
            logger.warning("Wave reconcile failed for %s: %s", order_number, e)

    return Response({
        "order_number": order.order_number,
        "payment_status": order.payment_status,
        "status": order.status,
        "payment_method": order.payment_method,
        "wave_launch_url": order.wave_launch_url,
    })


def _paid_amount_ok(order, session):
    """Le montant encaissé par Wave doit couvrir ce que la commande devait
    coûter. Garde-fou si le montant de la commande et celui de la session
    divergent (prix modifié, session réutilisée…)."""
    raw = session.get("amount")
    if raw in (None, ""):
        return True  # charge utile partielle (anciens tests, réponses tronquées)
    try:
        paid = round(float(raw))
    except (TypeError, ValueError):
        return False
    _fee, expected = wave.checkout_amounts(order.subtotal)
    return paid >= expected


def _apply_checkout_result(order, session, *, source):
    """Idempotently move an order forward from a Checkout Session payload
    (from either the webhook or a reconcile GET).

    Le webhook et la vérification au retour de la cliente arrivent souvent en
    même temps : la commande est verrouillée (select_for_update) pour que le
    stock ne soit déduit qu'une fois et que les messages ne partent qu'une
    fois. Les tâches de fond ne démarrent qu'après la validation en base."""
    payment_status = session.get("payment_status")
    if payment_status == "succeeded":
        with transaction.atomic():
            locked = Order.objects.select_for_update().get(pk=order.pk)
            if locked.payment_status == PaymentStatus.PAID:
                order.refresh_from_db()
                return None
            if not _paid_amount_ok(locked, session):
                locked.payment_error_code = "amount_mismatch"
                locked.save(update_fields=["payment_error_code", "updated_at"])
                logger.error("Order %s: Wave amount %s below expected", locked.order_number, session.get("amount"))
                try:
                    from catalog.services.ops_alerts import alert_ops
                    alert_ops(
                        f"Montant Wave incohérent · {locked.order_number}",
                        f"Wave a encaissé {session.get('amount')} FCFA, montant attendu "
                        f"{wave.checkout_amounts(locked.subtotal)[1]} FCFA. Commande non validée.",
                    )
                except Exception:  # noqa: BLE001
                    logger.exception("ops alert failed for amount mismatch on %s", locked.order_number)
                order.refresh_from_db()
                return None
            # Annulée pour abandon (reconcile_wave_orders) mais payée quand
            # même : la cliente a payé, la commande reprend.
            revived = locked.status == OrderStatus.CANCELLED and locked.payment_error_code == "abandoned"
            locked.payment_status = PaymentStatus.PAID
            locked.paid_at = timezone.now()
            locked.wave_transaction_id = session.get("transaction_id", "") or locked.wave_transaction_id
            if locked.status == OrderStatus.PENDING or revived:
                locked.status = OrderStatus.CONFIRMED
            if revived:
                locked.payment_error_code = ""
                locked.items.filter(status=OrderStatus.CANCELLED).update(status=OrderStatus.CONFIRMED)
                logger.warning("Order %s paid after abandonment cancel: revived", locked.order_number)
            locked.save(update_fields=[
                "payment_status", "paid_at", "wave_transaction_id", "status", "payment_error_code", "updated_at",
            ])
            logger.info("Order %s marked PAID via %s", locked.order_number, source)
            try:
                inventory.deduct_for_order(locked)
            except inventory.InsufficientStockError as e:
                logger.error("Stock deduction failed for paid order %s: %s", locked.order_number, e)
                try:
                    from catalog.services.ops_alerts import alert_ops
                    alert_ops(
                        f"Stock insuffisant après paiement · {locked.order_number}",
                        f"{e} — vérifiez et ajustez l'inventaire manuellement.",
                    )
                except Exception:  # noqa: BLE001
                    logger.exception("ops alert failed for stock shortfall on %s", locked.order_number)
            order_id, order_number = locked.id, locked.order_number
            transaction.on_commit(lambda: _fire_async(_notify_paid, order_id))
            # Still open the delivery record — the vendor fulfils/ships
            # regardless of when they were paid.
            transaction.on_commit(lambda: _fire_async(delivery.ensure_delivery_by_number, order_number))
            # Vendor payout fires the moment payment clears, not on delivery —
            # see catalog.services.settlement (manual clawback via
            # reverse_settlement if the order is later cancelled).
            transaction.on_commit(lambda: _fire_async(settlement.settle_on_payment, order_id))
        order.refresh_from_db()
        return "paid"

    if payment_status in ("cancelled", "failed", "processing"):
        err = session.get("last_payment_error") or {}
        if err.get("code"):
            order.payment_error_code = err["code"]
            order.save(update_fields=["payment_error_code", "updated_at"])
    return None


# --- Webhook ----------------------------------------------------------------

def _client_ip(request):
    fwd = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR", "")


@csrf_exempt
def wave_webhook(request):
    if request.method != "POST":
        return JsonResponse({"error": "method not allowed"}, status=405)

    ip = _client_ip(request)
    if ip not in settings.WAVE_WEBHOOK_IPS:
        if settings.DEBUG:
            logger.warning("Wave webhook from non-allowlisted IP %s (allowed in DEBUG)", ip)
        else:
            logger.warning("Rejected Wave webhook from IP %s", ip)
            return JsonResponse({"error": "forbidden"}, status=403)

    raw = request.body
    if not wave.verify_webhook_signature(raw, request.META.get("HTTP_WAVE_SIGNATURE", "")):
        return JsonResponse({"error": "invalid signature"}, status=401)

    try:
        event = json.loads(raw.decode())
    except (ValueError, UnicodeDecodeError):
        return JsonResponse({"error": "bad body"}, status=400)

    event_id = event.get("id")
    event_type = event.get("type", "")
    if not event_id:
        return JsonResponse({"error": "missing event id"}, status=400)

    log, created = WaveWebhookEvent.objects.get_or_create(
        event_id=event_id,
        defaults={"event_type": event_type, "payload": event},
    )
    if not created:
        return JsonResponse({"received": True, "duplicate": True})

    # Respond fast; do the work now (it's quick) but never let it 500 the ack.
    try:
        _process_event(event_type, event.get("data") or {})
        log.processed_at = timezone.now()
        log.save(update_fields=["processed_at"])
    except Exception as e:  # noqa: BLE001
        logger.exception("Wave webhook %s processing failed", event_id)
        log.process_error = str(e)
        log.save(update_fields=["process_error"])
        # Still 200: we've stored the event; a replay/cron can reprocess.
    return JsonResponse({"received": True})


def _process_event(event_type, data):
    if event_type == "checkout.session.completed":
        _handle_checkout_event(data)
    elif event_type == "checkout.session.payment_failed":
        _handle_checkout_event(data)
    elif event_type in ("merchant.payment_received", "b2b.payment_received"):
        logger.info("Wave %s received (Phase 2): %s", event_type, data.get("id"))
    elif event_type == "test.test_event":
        logger.info("Wave test webhook received")
    else:
        logger.info("Unhandled Wave webhook type: %s", event_type)


def _handle_checkout_event(data):
    ref = data.get("client_reference")
    session_id = data.get("id")

    # Subscription payments use a "sub-<id>" reference — route them out.
    if ref and ref.startswith("sub-"):
        from vendors.services import subscription
        subscription.handle_subscription_ref(ref, data)
        return

    # A vendor settling their outstanding POS commission — "comm-<id>".
    if ref and ref.startswith("comm-"):
        from catalog.services import commission
        commission.handle_commission_ref(ref, data)
        return

    order = None
    if ref:
        order = Order.objects.filter(order_number=ref).first()
    if order is None and session_id:
        order = Order.objects.filter(wave_checkout_session_id=session_id).first()
    if order is None:
        logger.warning("Wave checkout webhook: no order for ref=%s session=%s", ref, session_id)
        return
    _apply_checkout_result(order, data, source="webhook")

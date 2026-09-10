"""Cancellations, refunds and dispute resolution around the escrow.

Money model recap: the buyer pays Zayan via a Wave checkout session (products
only — delivery is cash to the courier). Vendors are paid out, per order, from
Zayan's wallet *after delivery*.

  - Before delivery + before the vendor is settled  -> a cancel can refund the
    buyer automatically (Wave checkout refund, full amount).
  - After the vendor has been settled                -> it's a dispute; a
    staffer resolves it and, if needed, triggers a manual payout reversal.

Wave's checkout refund is whole-session only, so automatic refunds are always
for the full product amount. Partial refunds are a manual/staff action.
"""

import logging

from django.db import transaction
from django.db.models import F
from django.utils import timezone

from catalog.models import (
    Delivery, DeliveryStatus, Order, OrderStatus, PaymentMethod, PaymentStatus,
    ProductVariant, Refund, RefundChannel, RefundStatus, SettlementStatus,
)
from catalog.services import wave

logger = logging.getLogger(__name__)

# Order statuses from which a buyer/vendor self-service cancel is still allowed.
_CANCELLABLE_STATUSES = {OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PROCESSING}
_LOCKED_DELIVERY_STATUSES = {DeliveryStatus.OUT_FOR_DELIVERY, DeliveryStatus.DELIVERED}


class RefundError(Exception):
    pass


class CancelBlocked(Exception):
    pass


# --- restock ---------------------------------------------------------------

def _restock_order(order):
    for item in order.items.select_related("variant", "product").exclude(status=OrderStatus.CANCELLED):
        if item.variant_id:
            ProductVariant.objects.filter(pk=item.variant_id).update(stock=F("stock") + item.quantity)
        elif item.product_id:
            item.product.stock = (item.product.stock or 0) + item.quantity
            item.product.save(update_fields=["stock"])


# --- eligibility ---------------------------------------------------------------

def cancel_eligibility(order):
    """(can_cancel: bool, can_auto_refund: bool, reason: str)."""
    status = str(order.status).upper()
    if status in (OrderStatus.CANCELLED, OrderStatus.REFUNDED):
        return False, False, "Cette commande est déjà annulée."
    if status not in _CANCELLABLE_STATUSES:
        return False, False, "La commande est déjà en cours de livraison — contactez le support."

    if Delivery.objects.filter(order=order, status__in=_LOCKED_DELIVERY_STATUSES).exists():
        return False, False, "La livraison a déjà démarré — contactez le support."

    settled = order.settlements.filter(status=SettlementStatus.PAID).exists()
    if settled:
        return False, False, "Le vendeur a déjà été réglé — ouvrez un litige."

    paid_online = (
        order.payment_status == PaymentStatus.PAID
        and order.payment_method == PaymentMethod.WAVE
        and bool(order.wave_checkout_session_id)
    )
    return True, paid_online, ""


# --- actions -----------------------------------------------------------------

@transaction.atomic
def cancel_order(order_number, *, reason, actor_role, actor=None):
    """Self-service cancel (buyer bearer token, or vendor). Restocks, cancels
    the delivery, and auto-refunds if the buyer paid online and the vendor
    hasn't been settled."""
    order = Order.objects.select_for_update().get(order_number=order_number)
    can, auto_refund, why = cancel_eligibility(order)
    if not can:
        raise CancelBlocked(why)

    _restock_order(order)
    order.items.exclude(status=OrderStatus.CANCELLED).update(
        status=OrderStatus.CANCELLED, updated_at=timezone.now()
    )
    order.status = OrderStatus.CANCELLED
    order.cancel_reason = (reason or "")[:255]
    order.cancelled_at = timezone.now()
    order.cancelled_by_role = actor_role
    order.save(update_fields=["status", "cancel_reason", "cancelled_at",
                              "cancelled_by_role", "updated_at"])

    Delivery.objects.filter(order=order).exclude(
        status__in=[DeliveryStatus.DELIVERED, DeliveryStatus.FAILED]
    ).update(status=DeliveryStatus.FAILED, failure_reason=f"Commande annulée ({actor_role})",
             failed_at=timezone.now(), updated_at=timezone.now())

    refund = None
    if auto_refund:
        refund = _do_refund(
            order, amount=order.subtotal, reason=reason or "Annulation",
            actor=actor, channel=RefundChannel.CHECKOUT_REFUND,
        )

    _notify_cancelled(order, actor_role)
    return order, refund


@transaction.atomic
def refund_order(order_number, *, amount=None, reason="", actor=None, allow_when_settled=False):
    """Staff / dispute refund. Full amount only (Wave checkout refund is
    whole-session); `amount` is recorded but the Wave call always refunds the
    session in full."""
    order = Order.objects.select_for_update().get(order_number=order_number)
    if order.payment_status == PaymentStatus.REFUNDED:
        raise RefundError("Commande déjà remboursée.")

    if not allow_when_settled and order.settlements.filter(status=SettlementStatus.PAID).exists():
        raise RefundError(
            "Le vendeur a été réglé. Reprenez d'abord le versement, puis remboursez."
        )

    channel = (
        RefundChannel.CHECKOUT_REFUND
        if order.wave_checkout_session_id and order.payment_status == PaymentStatus.PAID
        else RefundChannel.MANUAL
    )
    return _do_refund(
        order, amount=amount if amount is not None else order.subtotal,
        reason=reason, actor=actor, channel=channel,
    )


def _do_refund(order, *, amount, reason, actor, channel):
    refund = Refund.objects.create(
        order=order, amount=amount, reason=(reason or "")[:255],
        channel=channel, created_by=actor if getattr(actor, "pk", None) else None,
    )

    if channel == RefundChannel.CHECKOUT_REFUND:
        try:
            result = wave.refund_checkout(order.wave_checkout_session_id)
            refund.wave_refund_id = str(result.get("id", "") or "")
            refund.status = RefundStatus.DONE
        except wave.WaveError as e:
            refund.status = RefundStatus.FAILED
            refund.error = f"{e.code}: {e.message}"
            refund.save(update_fields=["status", "error", "updated_at"])
            _alert(f"Remboursement Wave ÉCHOUÉ · {order.order_number}",
                   f"{order.subtotal} XOF · {e.code}: {e.message}")
            raise RefundError(f"Wave a refusé le remboursement : {e}") from e
    else:
        # Manual / cash order — nothing to call, staff settle it out of band.
        refund.status = RefundStatus.DONE

    refund.save(update_fields=["wave_refund_id", "status", "updated_at"])

    order.payment_status = PaymentStatus.REFUNDED
    if str(order.status).upper() not in (OrderStatus.CANCELLED,):
        order.status = OrderStatus.REFUNDED
    order.save(update_fields=["payment_status", "status", "updated_at"])
    logger.info("Refund %s recorded for %s (%s)", refund.pk, order.order_number, channel)
    return refund


def _notify_cancelled(order, actor_role):
    try:
        from catalog.services.whatsapp import whatsapp_service
        whatsapp_service.notify_order_cancelled(order, actor_role)
    except Exception:  # noqa: BLE001
        logger.exception("cancel notification failed for %s", order.order_number)


def _alert(subject, detail=""):
    try:
        from catalog.services.ops_alerts import alert_ops
        alert_ops(subject, detail)
    except Exception:  # noqa: BLE001
        logger.exception("ops alert failed: %s", subject)

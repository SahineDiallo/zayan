"""Delivery operations — one Delivery per (order, vendor).

Each vendor runs their own livreurs and delivers their slice of an order.
Marking a Delivery DELIVERED advances that vendor's items to DELIVERED and
releases that vendor's payout, independently of the other vendors on the order.
Zayan staff can see every vendor's deliveries and rosters.
"""

import logging

from django.db import transaction
from django.utils import timezone

from catalog.models import (
    Delivery, DeliveryStatus, FulfilmentMode, Order, OrderChannel,
    OrderStatus, PaymentMethod, PaymentStatus, VendorQuartierDefault,
)
from catalog.services import inventory

logger = logging.getLogger(__name__)

_FLOW = {
    DeliveryStatus.UNASSIGNED: {DeliveryStatus.ASSIGNED, DeliveryStatus.PREPARING},
    DeliveryStatus.ASSIGNED: {DeliveryStatus.PREPARING, DeliveryStatus.PICKED_UP, DeliveryStatus.UNASSIGNED},
    DeliveryStatus.PREPARING: {DeliveryStatus.ASSIGNED, DeliveryStatus.PICKED_UP, DeliveryStatus.UNASSIGNED},
    DeliveryStatus.PICKED_UP: {DeliveryStatus.OUT_FOR_DELIVERY, DeliveryStatus.ASSIGNED},
    DeliveryStatus.OUT_FOR_DELIVERY: {DeliveryStatus.DELIVERED, DeliveryStatus.FAILED},
    DeliveryStatus.FAILED: {DeliveryStatus.OUT_FOR_DELIVERY, DeliveryStatus.DELIVERED},
    DeliveryStatus.DELIVERED: set(),
    DeliveryStatus.CANCELLED: set(),
}

# Étape de livraison → statut des articles de la boutique : la livraison fait
# avancer les articles, et la commande suit ses articles.
_ITEM_STATUS_FOR = {
    DeliveryStatus.PREPARING: OrderStatus.PROCESSING,
    DeliveryStatus.PICKED_UP: OrderStatus.SHIPPED,
    DeliveryStatus.OUT_FOR_DELIVERY: OrderStatus.SHIPPED,
    DeliveryStatus.FAILED: OrderStatus.SHIPPED,
    DeliveryStatus.DELIVERED: OrderStatus.DELIVERED,
}

_TS_FIELD = {
    DeliveryStatus.ASSIGNED: "assigned_at",
    DeliveryStatus.PREPARING: "preparing_at",
    DeliveryStatus.PICKED_UP: "picked_up_at",
    DeliveryStatus.OUT_FOR_DELIVERY: "out_at",
    DeliveryStatus.DELIVERED: "delivered_at",
    DeliveryStatus.FAILED: "failed_at",
}


class DeliveryError(Exception):
    pass


def order_needs_delivery(order):
    """True when someone should physically deliver this order and it's far
    enough along to act on (buyer paid, or committed to cash on delivery)."""
    if order.channel == OrderChannel.POS:
        return False
    if order.fulfilment_mode != FulfilmentMode.ZAYAN_DELIVERS:
        return False
    if str(order.status).upper() in (OrderStatus.CANCELLED, OrderStatus.REFUNDED):
        return False
    return (
        order.payment_status == PaymentStatus.PAID
        or order.payment_method == PaymentMethod.CASH
    )


def _order_vendor_ids(order):
    return {
        v for v in order.items.exclude(status=OrderStatus.CANCELLED)
        .values_list("product__vendor_id", flat=True) if v
    }


def _vendor_cod_share(order, vendor_id, vendor_count):
    """The delivery fee split — one flat fee per order, divided evenly across
    the vendors that have a delivery on it (so the buyer isn't charged N times
    at the door for a multi-vendor order)."""
    fee = order.shipping_cost or 0
    if vendor_count <= 1:
        return fee
    return round(fee / vendor_count)


def ensure_deliveries(order):
    """Idempotently create one Delivery per vendor on the order, applying each
    vendor's quartier default livreur. Returns the Delivery rows."""
    if not order_needs_delivery(order):
        return []
    vendor_ids = _order_vendor_ids(order)
    if not vendor_ids:
        return []
    rows = []
    for vid in vendor_ids:
        delivery, created = Delivery.objects.get_or_create(
            order=order, vendor_id=vid,
            defaults={
                "quartier": order.shipping_quartier or "",
                "cod_amount": _vendor_cod_share(order, vid, len(vendor_ids)),
            },
        )
        if created:
            logger.info("Delivery created: %s / vendor %s", order.order_number, vid)
            _apply_quartier_default(delivery)
        rows.append(delivery)
    return rows


# Kept for callers that used the old name.
ensure_delivery = ensure_deliveries


def ensure_delivery_by_number(order_number):
    try:
        return ensure_deliveries(Order.objects.get(order_number=order_number))
    except Order.DoesNotExist:
        return []


def _apply_quartier_default(delivery):
    if not delivery.quartier or delivery.driver_id:
        return
    default = (
        VendorQuartierDefault.objects
        .filter(vendor_id=delivery.vendor_id, quartier__iexact=delivery.quartier)
        .select_related("driver")
        .first()
    )
    if not default or not default.driver.is_active:
        return
    delivery.driver = default.driver
    delivery.status = DeliveryStatus.ASSIGNED
    delivery.assigned_at = timezone.now()
    delivery.save(update_fields=["driver", "status", "assigned_at", "updated_at"])
    logger.info("Delivery %s auto-assigned to %s (quartier default)", delivery.pk, default.driver.name)
    _notify_assignment(delivery)


def _notify_assignment(delivery):
    """Livreur et cliente sont prévenus à chaque attribution, y compris
    automatique (avant, seule l'attribution manuelle envoyait un message, et
    jamais au livreur). Un échec d'envoi ne bloque jamais la livraison."""
    from catalog.services.whatsapp import whatsapp_service
    for fn in (whatsapp_service.notify_driver_assigned, whatsapp_service.notify_delivery_assigned):
        try:
            fn(delivery)
        except Exception:  # noqa: BLE001
            logger.exception("assignment notification failed for delivery %s", delivery.pk)


def backfill_deliveries(*, since_days=120):
    """Create per-vendor Delivery rows for recent qualifying orders that lack
    them. Returns the number of rows actually created."""
    from datetime import timedelta

    before = Delivery.objects.count()
    qs = (
        Order.objects.filter(
            fulfilment_mode=FulfilmentMode.ZAYAN_DELIVERS,
            created_at__gte=timezone.now() - timedelta(days=since_days),
        )
        .exclude(channel=OrderChannel.POS)
    )
    for order in qs.iterator():
        ensure_deliveries(order)
    return Delivery.objects.count() - before


@transaction.atomic
def assign_driver(delivery, driver):
    if driver.vendor_id != delivery.vendor_id:
        raise DeliveryError("Ce livreur appartient à une autre boutique.")
    d = Delivery.objects.select_for_update().get(pk=delivery.pk)
    d.driver = driver
    if d.status == DeliveryStatus.UNASSIGNED:
        d.status = DeliveryStatus.ASSIGNED
        d.assigned_at = timezone.now()
        d.save(update_fields=["driver", "status", "assigned_at", "updated_at"])
    else:
        d.save(update_fields=["driver", "updated_at"])
    return d


@transaction.atomic
def set_status(delivery, new_status, *, recipient_name="", delivery_note="",
               failure_reason="", proof_photo=None, cod_collected=None):
    d = Delivery.objects.select_for_update().get(pk=delivery.pk)
    new_status = str(new_status).upper()

    if new_status != d.status and new_status not in _FLOW.get(d.status, set()):
        raise DeliveryError(f"Transition {d.status} → {new_status} non autorisée.")
    if new_status in (DeliveryStatus.ASSIGNED, DeliveryStatus.PICKED_UP,
                      DeliveryStatus.OUT_FOR_DELIVERY) and d.driver_id is None:
        raise DeliveryError("Assignez d'abord un livreur.")

    old_status = d.status
    fields = {"updated_at", "status"}
    d.status = new_status
    ts_field = _TS_FIELD.get(new_status)
    if ts_field and not getattr(d, ts_field):
        setattr(d, ts_field, timezone.now())
        fields.add(ts_field)
    if recipient_name:
        d.recipient_name = recipient_name[:150]; fields.add("recipient_name")
    if delivery_note:
        d.delivery_note = delivery_note; fields.add("delivery_note")
    if failure_reason:
        d.failure_reason = failure_reason; fields.add("failure_reason")
    if proof_photo is not None:
        d.proof_photo = proof_photo; fields.add("proof_photo")
    if cod_collected is not None:
        d.cod_collected = bool(cod_collected); fields.add("cod_collected")

    d.save(update_fields=list(fields))

    # Cash-on-delivery orders commit their stock the first time this vendor's
    # delivery becomes "in hand" — the vendor has actually started fulfilling
    # it. WAVE orders deduct on payment confirmation instead (wave_views.py),
    # never here, since Wave's webhook already handles that order's stock.
    if (
        new_status in inventory.COMMITTED_DELIVERY_STATUSES
        and old_status not in inventory.COMMITTED_DELIVERY_STATUSES
        and d.order.payment_method != PaymentMethod.WAVE
    ):
        try:
            inventory.deduct_for_order(d.order, vendor_id=d.vendor_id)
        except inventory.InsufficientStockError as e:
            logger.error("Stock deduction failed for delivery %s: %s", d.pk, e)
            try:
                from catalog.services.ops_alerts import alert_ops
                alert_ops(
                    f"Stock insuffisant à la préparation · {d.order.order_number}",
                    f"{e} — vérifiez et ajustez l'inventaire manuellement.",
                )
            except Exception:  # noqa: BLE001
                logger.exception("ops alert failed for stock shortfall on delivery %s", d.pk)

    _sync_items(d)
    if new_status == DeliveryStatus.DELIVERED:
        _on_delivered(d)
    return d


# Statuts d'articles que seule la livraison donne : la page Commandes ne peut
# plus les choisir quand la boutique a une livraison sur la commande.
DELIVERY_DRIVEN_ITEM_STATUSES = frozenset({
    OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED,
})
DELIVERY_DRIVEN_MESSAGE = "Cette commande a une livraison : faites-la avancer depuis la page Livraisons."


def item_status_is_delivery_driven(item, new_status):
    """Vrai quand ce statut doit venir de la livraison de la boutique de l'article."""
    return new_status in DELIVERY_DRIVEN_ITEM_STATUSES and Delivery.objects.filter(
        order_id=item.order_id, vendor_id=item.product.vendor_id,
    ).exclude(status=DeliveryStatus.CANCELLED).exists()


def _sync_items(delivery):
    """Met les articles actifs de la boutique au statut de l'étape, puis
    recalcule la commande (Livrée seulement quand toutes les boutiques le sont)."""
    item_status = _ITEM_STATUS_FOR.get(delivery.status)
    if item_status is None:
        return
    order = delivery.order
    order.items.filter(product__vendor_id=delivery.vendor_id).exclude(
        status__in=[OrderStatus.CANCELLED, OrderStatus.REFUNDED, item_status]
    ).update(status=item_status, updated_at=timezone.now())
    order.sync_status_from_items()


def _on_delivered(delivery):
    order = delivery.order

    from catalog.services import settlement

    vendor_id = delivery.vendor_id
    order_number = order.order_number

    def _settle():
        try:
            settlement.settle_vendor_on_delivery(order_number, vendor_id)
        except Exception:  # noqa: BLE001
            logger.exception("settle_vendor_on_delivery failed for %s / %s", order_number, vendor_id)

    transaction.on_commit(_settle)

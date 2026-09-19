"""Stock leaves the shelf at exactly two moments — never at checkout:

  - a WAVE order: when Wave confirms payment (catalog.wave_views._apply_checkout_result)
  - a CASH order: when that vendor's delivery first reaches a "committed"
    status — PREPARING, or later (PICKED_UP/OUT_FOR_DELIVERY/DELIVERED/FAILED,
    in case a delivery skips PREPARING outright) — see
    catalog.services.delivery.set_status

Checkout only ever *checks* stock is available; it no longer commits the
deduction. This means two people can both pass the check for the last unit
before either one's order reaches its trigger — whichever one's trigger
fires first wins the stock, the other's deduction raises
InsufficientStockError. That trade-off is deliberate: it's what buys
accurate, gate-kept inventory instead of committing stock to orders that
might never be paid or fulfilled.

Every OrderItem carries `stock_deducted`, so every entry point below — and
every restock path (buyer/vendor cancel, staff refund, admin bulk-cancel,
vendor line rejection) — is idempotent no matter how many times it runs or
in what order.
"""

import logging

from django.db import transaction
from django.db.models import F

from catalog.models import OrderStatus, Product, ProductVariant

logger = logging.getLogger(__name__)

# A delivery that has reached any of these has committed to fulfilling the
# order — this is the CASH-order deduction trigger. Includes everything past
# ASSIGNED so a flow that jumps straight from ASSIGNED to PICKED_UP (skipping
# PREPARING) still deducts correctly.
COMMITTED_DELIVERY_STATUSES = frozenset({
    "PREPARING", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED",
})


class InsufficientStockError(Exception):
    pass


def _deduct_one(item):
    """Decrement stock for one item, if not already done. Caller must hold
    the row lock (select_for_update) via the enclosing atomic block."""
    if item.stock_deducted:
        return
    if item.variant_id:
        variant = ProductVariant.objects.select_for_update().get(pk=item.variant_id)
        if variant.stock < item.quantity:
            raise InsufficientStockError(f"Stock insuffisant pour {item.product_name}")
        variant.stock -= item.quantity
        variant.save(update_fields=["stock"])
    else:
        product = Product.objects.select_for_update().get(pk=item.product_id)
        if product.stock < item.quantity:
            raise InsufficientStockError(f"Stock insuffisant pour {item.product_name}")
        product.stock -= item.quantity
        product.save(update_fields=["stock"])
    item.stock_deducted = True
    item.save(update_fields=["stock_deducted", "updated_at"])


def _restock_one(item):
    if not item.stock_deducted:
        return
    if item.variant_id:
        ProductVariant.objects.filter(pk=item.variant_id).update(stock=F("stock") + item.quantity)
    else:
        Product.objects.filter(pk=item.product_id).update(stock=F("stock") + item.quantity)
    item.stock_deducted = False
    item.save(update_fields=["stock_deducted", "updated_at"])


@transaction.atomic
def deduct_for_order(order, *, vendor_id=None):
    """Deduct stock for every not-yet-deducted, non-cancelled item on this
    order (optionally scoped to one vendor's items). Safe to call repeatedly
    — already-deducted items are skipped. Raises InsufficientStockError on
    the first item that can't be covered; items deducted before that point
    in this call stay deducted (caller decides whether to alert ops)."""
    items = order.items.filter(stock_deducted=False).exclude(status=OrderStatus.CANCELLED)
    if vendor_id is not None:
        items = items.filter(product__vendor_id=vendor_id)
    for item in items.select_related("product", "variant"):
        _deduct_one(item)


@transaction.atomic
def restock_item(item):
    """Give one item's stock back, if it had actually been deducted."""
    _restock_one(item)


@transaction.atomic
def restock_order(order, *, vendor_id=None):
    """Give back every deducted item on this order (optionally scoped to one
    vendor). Safe to call repeatedly / alongside restock_item on the same items."""
    items = order.items.filter(stock_deducted=True)
    if vendor_id is not None:
        items = items.filter(product__vendor_id=vendor_id)
    for item in items.select_related("product", "variant"):
        _restock_one(item)


@transaction.atomic
def consume_stock_for_item(item):
    """Called when an item leaves CANCELLED for an active status. Only
    re-deducts if this order/vendor has already passed its deduction
    trigger (Wave paid, or this vendor's delivery already committed) —
    otherwise the item just waits for that trigger like any other item,
    and will be picked up by deduct_for_order() when it fires."""
    from catalog.models import Delivery, PaymentMethod, PaymentStatus

    order = item.order
    if order.payment_method == PaymentMethod.WAVE:
        trigger_passed = order.payment_status == PaymentStatus.PAID
    else:
        vendor_id = item.product.vendor_id
        delivery_row = Delivery.objects.filter(order=order, vendor_id=vendor_id).first()
        trigger_passed = bool(delivery_row and delivery_row.status in COMMITTED_DELIVERY_STATUSES)

    if trigger_passed:
        _deduct_one(item)

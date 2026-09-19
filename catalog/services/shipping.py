"""Delivery-fee resolution for checkout.

The delivery fee was previously a flat 2 500 F guess, charged on every order
regardless of what — if anything — the vendor actually asks for delivery.
That's wrong: each vendor runs their own livreur (see catalog.services.
delivery) and sets their own price, either per quartier (VendorDeliveryZone)
or as a shop-wide default (Vendor.default_delivery_fee).

A cart is only ever priced with a concrete number when there is exactly one
vendor on it AND that vendor has actually configured a fee for it. In every
other case — no config, or several vendors on the same order (each with
their own livreur and price, which can't be collapsed into one line-item
figure) — checkout shows "à discuter avec le livreur" instead of a number.
The buyer and courier settle it directly; see Delivery.cod_amount, which
staff/vendor reconcile manually either way.
"""
from decimal import Decimal

FREE_SHIPPING_THRESHOLD = Decimal('50000')


def compute_shipping(vendor_ids, subtotal, quartier=""):
    """Returns (fee: Decimal, to_be_discussed: bool).

    `vendor_ids` may contain duplicates/None — only the distinct real ids
    matter. `to_be_discussed=True` always pairs with fee=0: no charge is
    shown or collected at checkout, the number is simply unknown yet.
    """
    subtotal = Decimal(str(subtotal or 0))
    if subtotal >= FREE_SHIPPING_THRESHOLD:
        return Decimal('0'), False

    distinct_vendor_ids = {v for v in vendor_ids if v}
    if len(distinct_vendor_ids) != 1:
        # No identifiable vendor, or several on the same order — each has
        # their own livreur and price; no single figure represents that.
        return Decimal('0'), True

    from vendors.models import Vendor, VendorDeliveryZone

    vendor_id = next(iter(distinct_vendor_ids))

    if quartier:
        zone = VendorDeliveryZone.objects.filter(
            vendor_id=vendor_id, zone_name__iexact=quartier
        ).first()
        if zone:
            return zone.fee, False

    vendor = Vendor.objects.filter(id=vendor_id).only('default_delivery_fee').first()
    if vendor and vendor.default_delivery_fee and vendor.default_delivery_fee > 0:
        return vendor.default_delivery_fee, False

    return Decimal('0'), True

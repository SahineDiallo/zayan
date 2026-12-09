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

Zayan n'impose pas de livraison gratuite au-delà d'un montant : c'est à la
boutique de décider de ses frais, quel que soit le total de la commande.
"""
from decimal import Decimal


def compute_shipping(vendor_ids, quartier=""):
    """Returns (fee: Decimal, to_be_discussed: bool).

    `vendor_ids` may contain duplicates/None — only the distinct real ids
    matter. `to_be_discussed=True` always pairs with fee=0: no charge is
    shown or collected at checkout, the number is simply unknown yet.
    """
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


def _norm(name):
    return " ".join((name or "").split()).casefold()


def available_zones(vendor_ids):
    """Zones où la commande peut être livrée, choisies par la (les) boutique(s).

    Renvoie None quand aucune boutique du panier n'a défini de zone : aucune
    restriction, la cliente choisit dans la liste générale. Sinon une liste
    [{"name", "fee"}] :
      - une boutique : ses zones, avec son prix pour chacune ;
      - plusieurs boutiques : les zones desservies par toutes celles qui en
        ont défini (fee=None : prix à discuter, comme compute_shipping).
    La liste peut être vide (boutiques sans zone commune)."""
    from vendors.models import VendorDeliveryZone

    ids = {v for v in vendor_ids if v}
    if not ids:
        return None
    by_vendor = {}
    for z in VendorDeliveryZone.objects.filter(vendor_id__in=ids).order_by("zone_name"):
        by_vendor.setdefault(z.vendor_id, {})[_norm(z.zone_name)] = z
    if not by_vendor:
        return None
    if len(ids) == 1:
        zones = next(iter(by_vendor.values())).values()
        return [{"name": z.zone_name, "fee": z.fee} for z in zones]
    common = set.intersection(*(set(z) for z in by_vendor.values()))
    first = next(iter(by_vendor.values()))
    return [{"name": first[k].zone_name, "fee": None} for k in sorted(common)]


def zone_is_served(vendor_ids, quartier):
    """(ok, zones) : ok=False si des zones sont définies et que `quartier`
    n'en fait pas partie."""
    zones = available_zones(vendor_ids)
    if zones is None:
        return True, None
    wanted = _norm(quartier)
    return any(_norm(z["name"]) == wanted for z in zones) and bool(wanted), zones

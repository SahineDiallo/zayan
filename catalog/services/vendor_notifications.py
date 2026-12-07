"""Événements des commandes et du stock → notifications de l'espace boutique (cloche et push).

Appelées là où part déjà le WhatsApp ; ``vendors.notifications.notify`` ne lève jamais d'erreur.
"""
import functools
import logging

from django.db import transaction

from vendors.models import Vendor, VendorNotificationKind
from vendors.notifications import notify

logger = logging.getLogger(__name__)

ORDERS_URL = "/vendeur/commandes"
INVENTORY_URL = "/vendeur/inventaire"


def _fcfa(amount) -> str:
    return f"{amount:,.0f}".replace(",", " ") + " FCFA"


def _articles(count: int) -> str:
    return f"{count} article{'s' if count > 1 else ''}"


def _first_name(order) -> str:
    parts = (order.customer_name or "").split()
    return parts[0] if parts else "Client"


def _never_raises(fn):
    """Une notification ne fait jamais échouer une commande : point de sauvegarde
    (la transaction de la commande reste utilisable) et erreur seulement journalisée."""
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        try:
            with transaction.atomic():
                return fn(*args, **kwargs)
        except Exception:  # noqa: BLE001
            logger.exception("Notification de l'espace impossible (%s)", fn.__name__)
            return None
    return wrapper


def _vendors_on(order):
    return Vendor.objects.filter(id__in=order.items.values_list("product__vendor_id", flat=True).distinct())


@_never_raises
def notify_new_order(order, vendor):
    """Nouvelle commande, avec la part de cette boutique seulement."""
    items = [i for i in order.items.select_related("product") if i.product and i.product.vendor_id == vendor.id]
    if not items:
        return None
    quantity = sum(i.quantity for i in items)
    total = sum((i.line_total for i in items), 0)
    return notify(
        vendor, VendorNotificationKind.ORDER_NEW,
        f"Nouvelle commande #{order.order_number}",
        f"{_first_name(order)} · {_articles(quantity)} · {_fcfa(total)}",
        ORDERS_URL, dedup_key=f"order-new:{order.id}:{vendor.id}", urgency="high",
    )


@_never_raises
def notify_order_cancelled(order, reason=""):
    for vendor in _vendors_on(order):
        notify(
            vendor, VendorNotificationKind.ORDER_CANCELLED,
            f"Commande #{order.order_number} annulée par le client",
            reason or f"{_first_name(order)} a annulé sa commande.",
            ORDERS_URL, dedup_key=f"order-cancelled:{order.id}:{vendor.id}", urgency="high",
        )


@_never_raises
def notify_claim_opened(claim):
    for vendor in _vendors_on(claim.order):
        notify(
            vendor, VendorNotificationKind.CLAIM_OPENED,
            f"Réclamation sur la commande #{claim.order.order_number}",
            claim.get_reason_display(),
            ORDERS_URL, dedup_key=f"claim:{claim.id}:{vendor.id}", urgency="high",
        )


@_never_raises
def notify_low_stock(vendor, variants):
    names = [v.product.name for v in variants[:3]]
    others = len(variants) - len(names)
    body = ", ".join(names) + (f" et {others} autre{'s' if others > 1 else ''}" if others > 0 else "")
    return notify(vendor, VendorNotificationKind.LOW_STOCK, f"Stock bas : {_articles(len(variants))}",
                  body, INVENTORY_URL)

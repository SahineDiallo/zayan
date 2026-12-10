"""Pastilles « à traiter » du tableau de bord des boutiques.

  GET /api/vendors/a-traiter/?vendor=<id>
  -> {"commandes": n, "livraisons": n, "inventaire": n}

Chaque nombre n'apparaît que si l'employé a le droit de la rubrique. Les
litiges n'ont pas de pastille : c'est l'équipe Zayan qui les traite.
"""
from django.core.exceptions import ValidationError
from django.db.models import Q
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from catalog.management.commands.check_low_stock import LOW_STOCK_THRESHOLD
from catalog.models import (
    Delivery, DeliveryStatus, Order, OrderChannel, OrderStatus, PaymentMethod, PaymentStatus, ProductVariant,
)

from .access import VendorPermission, has_vendor_access
from .models import Vendor


def orders_to_process(vendor):
    """Commandes en ligne confirmées (payées, ou en espèces) dont les articles
    de la boutique ne sont pas encore en préparation."""
    return Order.objects.filter(
        Q(payment_status=PaymentStatus.PAID) | Q(payment_method=PaymentMethod.CASH),
        channel=OrderChannel.ONLINE,
        items__product__vendor=vendor,
        items__status=OrderStatus.CONFIRMED,
    ).distinct().count()


def deliveries_to_process(vendor):
    return Delivery.objects.filter(
        vendor=vendor, status__in=[DeliveryStatus.UNASSIGNED, DeliveryStatus.FAILED],
    ).count()


def low_stock_variants(vendor):
    """Même règle que la commande check_low_stock."""
    return ProductVariant.objects.filter(
        product__vendor=vendor, product__is_active=True, is_active=True,
        stock__gt=0, stock__lt=LOW_STOCK_THRESHOLD,
    ).count()


_COUNTS = (
    ("commandes", VendorPermission.ORDERS, orders_to_process),
    ("livraisons", VendorPermission.ORDERS, deliveries_to_process),
    ("inventaire", VendorPermission.PRODUCTS, low_stock_variants),
)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def to_process(request):
    try:
        vendor = Vendor.objects.filter(pk=request.query_params.get("vendor")).first()
    except (ValueError, ValidationError):
        vendor = None
    if vendor is None:
        raise PermissionDenied("Boutique introuvable.")
    data = {key: count(vendor) for key, perm, count in _COUNTS if has_vendor_access(request.user, vendor, perm)}
    if not data:
        raise PermissionDenied("Vous n'avez pas accès à cette boutique.")
    return Response(data)

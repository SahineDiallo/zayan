"""Comptabilité des livreurs d'une boutique : paie due et versée, argent
encaissé à la porte et remis à la boutique.

Le paiement en ligne (Wave) ne couvre que les produits : les frais de
livraison se paient toujours en espèces au livreur (voir wave_views). Pour une
commande payée en espèces, le livreur encaisse aussi les produits de la
boutique. Les périodes sont des dates de Dakar (TIME_ZONE), bornes comprises.
"""
from decimal import Decimal
from uuid import UUID

from django.db.models import Sum
from django.db.models.functions import TruncDate

from catalog.models import (
    Delivery, DeliveryStatus, DriverPayMode, Expense, ExpenseCategory, ExpenseRecurrence,
    OrderStatus, PaymentMethod,
)

ZERO = Decimal("0")
_INACTIVE_ITEMS = (OrderStatus.CANCELLED, OrderStatus.REFUNDED)
_NOT_IN_PROGRESS = (DeliveryStatus.UNASSIGNED, DeliveryStatus.DELIVERED, DeliveryStatus.FAILED,
                    DeliveryStatus.CANCELLED)


def products_total(order, vendor_id):
    """Produits de la boutique dans la commande, articles annulés ou remboursés exclus."""
    items = order.items.filter(product__vendor_id=vendor_id).exclude(status__in=_INACTIVE_ITEMS)
    return sum((Decimal(item.line_total) for item in items), ZERO)


def cash_collected(delivery):
    """Argent que le livreur a reçu de la cliente pour cette livraison."""
    if delivery.status != DeliveryStatus.DELIVERED:
        return ZERO
    cash = Decimal(delivery.cod_amount) if delivery.cod_collected else ZERO
    if delivery.order.payment_method == PaymentMethod.CASH:
        cash += products_total(delivery.order, delivery.vendor_id)
    return cash


def _delivered(driver, start, end):
    return Delivery.objects.filter(
        driver=driver, status=DeliveryStatus.DELIVERED,
        delivered_at__date__gte=start, delivered_at__date__lte=end,
    )


def worked_days(driver, start, end):
    """Jours (heure de Dakar) avec au moins une livraison Livrée."""
    days = _delivered(driver, start, end).annotate(day=TruncDate("delivered_at"))
    return days.order_by().values("day").distinct().count()


def months(start, end):
    """Mois civils touchés par la période, sans prorata."""
    return (end.year - start.year) * 12 + end.month - start.month + 1


def pay_due(driver, start, end, *, days=None, delivered=None):
    rate = Decimal(driver.pay_rate or 0)
    if driver.pay_mode == DriverPayMode.DAILY:
        units = worked_days(driver, start, end) if days is None else days
    elif driver.pay_mode == DriverPayMode.MONTHLY:
        units = months(start, end)
    elif driver.pay_mode == DriverPayMode.PER_DELIVERY:
        units = _delivered(driver, start, end).count() if delivered is None else delivered
    else:
        units = 0
    return rate * units


def _driver_expenses(**filters):
    return Expense.objects.filter(
        category=ExpenseCategory.DRIVERS, recurrence=ExpenseRecurrence.NONE, **filters
    )


def pay_paid(driver, start, end):
    total = _driver_expenses(driver=driver, date__gte=start, date__lte=end).aggregate(s=Sum("amount"))["s"]
    return total or ZERO


def statement(driver, start, end):
    """Relevé d'un livreur sur la période (montants en Decimal)."""
    delivered = list(_delivered(driver, start, end).select_related("order").order_by("-delivered_at"))
    cash = {d.pk: cash_collected(d) for d in delivered}
    collected = sum(cash.values(), ZERO)
    remitted = sum((cash[d.pk] for d in delivered if d.cod_remitted_at), ZERO)
    pending = Delivery.objects.filter(
        driver=driver, status=DeliveryStatus.DELIVERED, cod_remitted_at__isnull=True,
    ).select_related("order")
    days = worked_days(driver, start, end)
    due = pay_due(driver, start, end, days=days, delivered=len(delivered))
    paid = pay_paid(driver, start, end)
    return {
        "driver": {
            "id": driver.pk, "name": driver.name, "vendor_id": driver.vendor_id,
            "vendor_name": driver.vendor.name, "pay_mode": driver.pay_mode,
            "pay_mode_display": driver.get_pay_mode_display(), "pay_rate": Decimal(driver.pay_rate or 0),
        },
        "start": start.isoformat(), "end": end.isoformat(),
        "delivered": len(delivered),
        "failed": Delivery.objects.filter(
            driver=driver, status=DeliveryStatus.FAILED,
            failed_at__date__gte=start, failed_at__date__lte=end,
        ).count(),
        "in_progress": Delivery.objects.filter(driver=driver).exclude(status__in=_NOT_IN_PROGRESS).count(),
        "fees": sum((Decimal(d.cod_amount) for d in delivered), ZERO),
        "cash_collected": collected,
        "cash_remitted": remitted,
        "cash_to_remit": collected - remitted,
        "cash_to_remit_total": sum((cash_collected(d) for d in pending), ZERO),
        "worked_days": days,
        "pay_due": due,
        "pay_paid": paid,
        "pay_remaining": due - paid,
        "deliveries": [
            {
                "id": d.pk, "order_number": d.order.order_number, "delivered_at": d.delivered_at.isoformat(),
                "fee": Decimal(d.cod_amount), "cash": cash[d.pk], "remitted": d.cod_remitted_at is not None,
            }
            for d in delivered
        ],
    }


_ROW_KEYS = ("delivered", "failed", "fees", "pay_due", "pay_paid", "pay_remaining", "cash_to_remit_total")


def accounts(vendor, start, end):
    """Totaux de la boutique sur la période et une ligne par livreur."""
    fees = Delivery.objects.filter(
        vendor=vendor, status=DeliveryStatus.DELIVERED,
        delivered_at__date__gte=start, delivered_at__date__lte=end,
    ).aggregate(s=Sum("cod_amount"))["s"] or ZERO
    cost = _driver_expenses(vendor=vendor, date__gte=start, date__lte=end).aggregate(s=Sum("amount"))["s"] or ZERO
    rows = []
    for driver in vendor.drivers.select_related("vendor"):
        s = statement(driver, start, end)
        if not driver.is_active and not any(s[k] for k in _ROW_KEYS):
            continue
        rows.append({
            "id": driver.pk, "name": driver.name, "is_active": driver.is_active,
            "pay_mode": driver.pay_mode, "pay_mode_display": s["driver"]["pay_mode_display"],
            **{k: s[k] for k in _ROW_KEYS},
        })
    return {
        "start": start.isoformat(), "end": end.isoformat(),
        "fees": fees, "drivers_cost": cost, "result": fees - cost, "drivers": rows,
    }


def as_json(value):
    """Montants en francs entiers (chaînes), identifiants en chaînes."""
    if isinstance(value, dict):
        return {k: as_json(v) for k, v in value.items()}
    if isinstance(value, list):
        return [as_json(v) for v in value]
    if isinstance(value, Decimal):
        return str(value.quantize(Decimal("1")))
    if isinstance(value, UUID):
        return str(value)
    return value

"""Safety-net sweep: auto-settle any Wave-paid order that hasn't been paid
out yet (covers settle_on_payment's background thread dying, a payout that
stayed PROCESSING on insufficient-funds and can now go through, or an order
paid before payout-on-payment shipped).

Payout no longer waits on delivery (see catalog.services.settlement's module
docstring) — this sweep now settles ANY paid, unsettled Wave order
regardless of delivery status, not just DELIVERED ones.

    python manage.py auto_settle_orders
    python manage.py auto_settle_orders --since-hours 48

Run it from cron every few minutes alongside the (future) daily multi-vendor
batch.
"""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db.models import Q
from django.utils import timezone

from catalog.models import Order, PaymentMethod, PaymentStatus, SettlementStatus
from catalog.services import settlement


class Command(BaseCommand):
    help = "Auto-settle Wave-paid orders that aren't paid out yet."

    def add_arguments(self, parser):
        parser.add_argument("--since-hours", type=int, default=72)

    def handle(self, *args, **opts):
        cutoff = timezone.now() - timedelta(hours=opts["since_hours"])
        candidates = (
            Order.objects.filter(
                payment_method=PaymentMethod.WAVE,
                payment_status=PaymentStatus.PAID,
                paid_at__gte=cutoff,
            )
            # Pas encore de versement, ou au moins un versement d'une boutique
            # pas encore payé (une commande multi-boutiques dont une seule
            # boutique a été payée doit être relancée pour les autres).
            .filter(
                Q(settlements__isnull=True)
                | Q(settlements__status__in=[
                    SettlementStatus.PENDING, SettlementStatus.PROCESSING, SettlementStatus.FAILED,
                ])
            )
            .distinct()
        )
        done = skipped = 0
        for order in candidates:
            rows = settlement.settle_on_payment(order.id)
            if not rows:
                skipped += 1
                continue
            for r in rows:
                tag = self.style.SUCCESS if r.status == "PAID" else self.style.WARNING
                self.stdout.write(tag(
                    f"  {order.order_number}  {r.vendor.name:<18} {r.net_amount:>8} -> {r.status}"
                    f"  {r.wave_payout_id or ''} {r.error_code or ''}"
                ))
            done += 1
        self.stdout.write(f"settled {done} order(s), skipped {skipped} (none created / already paid).")

"""Pay each vendor their share of a paid order via Wave payout.

    python manage.py settle_order ORD-20260908-abcdef1234
    python manage.py settle_order ORD-... --poll     # re-check a PROCESSING payout

For the daily-batch flow later this becomes a scheduled job over all
delivered-and-unsettled orders; for now it's a manual trigger for testing.
"""

from django.core.management.base import BaseCommand, CommandError

from catalog.models import Order
from catalog.services import settlement


class Command(BaseCommand):
    help = "Settle a paid order: Wave payout to each vendor's number."

    def add_arguments(self, parser):
        parser.add_argument("order_number")
        parser.add_argument("--poll", action="store_true",
                            help="Just refresh PROCESSING settlements from Wave.")
        parser.add_argument("--force", action="store_true",
                            help="Settle even if the order isn't marked DELIVERED (testing).")

    def handle(self, *args, **opts):
        num = opts["order_number"]
        try:
            order = Order.objects.get(order_number=num)
        except Order.DoesNotExist:
            raise CommandError(f"No order {num}")

        if opts["poll"]:
            rows = list(order.settlements.all())
            if not rows:
                raise CommandError("No settlements to poll — run without --poll first.")
            rows = [settlement.poll_settlement(r) for r in rows]
        else:
            self.stdout.write(f"Order {num}: subtotal {order.subtotal} FCFA, "
                              f"payment_status={order.payment_status}, status={order.status}")
            rows = settlement.settle_order(num, require_delivered=not opts["force"])

        for r in rows:
            line = (f"  {r.vendor.name:<20} net {r.net_amount:>10} -> {r.status}"
                    f"  payout={r.wave_payout_id or '-'}  fee={r.wave_fee or '-'}")
            if r.error_code:
                line += f"  ERROR {r.error_code}: {r.error_message}"
            self.stdout.write(self.style.SUCCESS(line) if r.status == "PAID"
                              else self.style.WARNING(line))

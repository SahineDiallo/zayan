"""Weekly sales digest (run from cron, e.g. Sunday night or Monday morning):

  - for every active vendor, total the last 7 days of committed sales
  - send one WhatsApp message: revenue, order count, best-selling product
  - vendors with zero orders in the window are skipped (nothing to report,
    and a "0 FCFA this week" message would just be discouraging noise)

    python manage.py send_weekly_digest
    python manage.py send_weekly_digest --dry-run
"""

from django.core.management.base import BaseCommand
from django.db.models import Q, Sum
from django.utils import timezone

from catalog.models import OrderChannel, OrderItem, PaymentMethod, PaymentStatus
from vendors.models import Vendor
from vendors.plans import SubscriptionStatus


class Command(BaseCommand):
    help = "Send each active vendor a WhatsApp summary of their last 7 days of sales."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **opts):
        from catalog.services.whatsapp import whatsapp_service

        dry = opts["dry_run"]
        since = timezone.now() - timezone.timedelta(days=7)
        sent = skipped_no_sales = skipped_no_phone = 0

        vendors = Vendor.objects.filter(
            is_active=True,
            subscription_status__in=[SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING],
        )

        for vendor in vendors:
            # Same "committed sale" rule as sales_summary()/mine(): paid
            # Wave, any CASH order, or a POS sale — an abandoned Wave
            # checkout never counted as a vente and shouldn't inflate this
            # digest either.
            items = OrderItem.objects.filter(
                product__vendor=vendor,
                order__created_at__gte=since,
            ).filter(
                Q(order__payment_status=PaymentStatus.PAID)
                | Q(order__payment_method=PaymentMethod.CASH)
                | Q(order__channel=OrderChannel.POS)
            )

            revenue = items.aggregate(total=Sum("line_total"))["total"] or 0
            order_count = items.values("order_id").distinct().count()
            if order_count == 0:
                skipped_no_sales += 1
                continue

            top = (
                items.values("product__name")
                .annotate(qty=Sum("quantity"))
                .order_by("-qty")
                .first()
            )

            if not (vendor.whatsapp_number or vendor.phone):
                skipped_no_phone += 1
                continue

            stats = {
                "revenue": revenue,
                "order_count": order_count,
                "top_product": top["product__name"] if top else None,
                "top_product_qty": top["qty"] if top else 0,
            }

            if dry:
                self.stdout.write(f"[dry-run] would send digest to {vendor.name}: {stats}")
            else:
                whatsapp_service.notify_weekly_summary(vendor, stats)
            sent += 1

        self.stdout.write(self.style.SUCCESS(
            f"Weekly digest done — sent={sent} no_sales={skipped_no_sales} no_phone={skipped_no_phone}"
        ))

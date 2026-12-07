"""Daily low-stock alerting (run from cron):

  - for every active vendor, find variants with 0 < stock < threshold
  - send one consolidated WhatsApp message per vendor (not one per item)
  - dedup for a few days per vendor so a still-low item doesn't re-alert
    every single day — only the dedup window expiring triggers another
    message. This is tracked on Vendor.last_low_stock_alert_at rather than
    Django's cache: this command runs as a fresh `manage.py` process each
    time cron fires it, so an in-memory cache (the default backend here,
    per univers_shoes/settings.py — no CACHES override) starts empty on
    every run and can never actually dedupe across invocations. That's fine
    for ops_alerts.py's dedup (it fires from request-handling code inside
    the same long-lived uWSGI process), but not for a cron command.

    python manage.py check_low_stock
    python manage.py check_low_stock --dry-run
"""

from django.core.management.base import BaseCommand
from django.utils import timezone

from catalog.models import ProductVariant
from catalog.services.vendor_notifications import notify_low_stock
from catalog.services.whatsapp import whatsapp_service
from vendors.models import Vendor
from vendors.plans import SubscriptionStatus

# Same threshold the inventory report and the vendor dashboard already use
# (catalog/views.py ProductViewSet.LOW_STOCK_THRESHOLD) — kept as a literal
# here rather than importing the viewset just for one constant.
LOW_STOCK_THRESHOLD = 5
DEDUP_DAYS = 3


class Command(BaseCommand):
    help = "Alert vendors by WhatsApp when their products are running low on stock."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **opts):
        dry = opts["dry_run"]
        alerted = skipped_dedup = skipped_no_phone = 0

        vendors = Vendor.objects.filter(
            is_active=True,
            subscription_status__in=[SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING],
        )

        for vendor in vendors:
            variants = list(
                ProductVariant.objects.filter(
                    product__vendor=vendor,
                    product__is_active=True,
                    is_active=True,
                    stock__gt=0,
                    stock__lt=LOW_STOCK_THRESHOLD,
                ).select_related("product")
            )
            if not variants:
                continue

            now = timezone.now()
            if vendor.last_low_stock_alert_at and (now - vendor.last_low_stock_alert_at).days < DEDUP_DAYS:
                skipped_dedup += 1
                continue

            if dry:
                self.stdout.write(f"[dry-run] would alert {vendor.name}: {len(variants)} low-stock item(s)")
            else:
                # Cloche et push de l'espace pour toutes les boutiques ;
                # WhatsApp en plus pour celles qui ont donné un numéro.
                notify_low_stock(vendor, variants)
                if vendor.whatsapp_number:
                    whatsapp_service.notify_low_stock(vendor, variants)
                else:
                    skipped_no_phone += 1
                vendor.last_low_stock_alert_at = now
                vendor.save(update_fields=["last_low_stock_alert_at"])
            alerted += 1

        self.stdout.write(self.style.SUCCESS(
            f"Low-stock check done — alerted={alerted} dedup_skipped={skipped_dedup} no_phone={skipped_no_phone}"
        ))

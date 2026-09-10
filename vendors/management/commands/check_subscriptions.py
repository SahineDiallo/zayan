"""Nightly subscription housekeeping (run from cron):

  - remind vendors whose access ends within N days
  - flip lapsed vendors to PAST_DUE (their storefront then hides for buyers)

The actual renewal invoice is created on demand when the vendor taps
"Renouveler" in /vendeur/abonnement — nothing is pre-invoiced here (a Wave
checkout session only lives 30 min).

    python manage.py check_subscriptions
    python manage.py check_subscriptions --remind-days 3 --dry-run
"""

from django.conf import settings
from django.core.management.base import BaseCommand
from django.utils import timezone

from catalog.services.whatsapp import whatsapp_service
from vendors.models import Vendor
from vendors.plans import SubscriptionStatus, VendorPlan

REMINDED_FLAG_HOURS = 20  # don't re-remind within this window


class Command(BaseCommand):
    help = "Remind vendors near renewal; mark lapsed subscriptions PAST_DUE."

    def add_arguments(self, parser):
        parser.add_argument("--remind-days", type=int, default=3)
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **opts):
        from datetime import timedelta

        now = timezone.now()
        dry = opts["dry_run"]
        dash = f"{settings.FRONTEND_URL.rstrip('/')}/vendeur/abonnement"
        grace_days = getattr(settings, "SUBSCRIPTION_GRACE_DAYS", 3)
        reminded = grace = lapsed = 0

        active_like = (SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING)
        # Diankh Bi has no recurring subscription — never dunned or lapsed.
        for vendor in Vendor.objects.filter(subscription_status__in=active_like).exclude(plan=VendorPlan.DIANKH_BI):
            until = vendor.access_until
            if not until:
                continue
            days_left = (until - now).days

            if until <= now:
                # Expired. Keep the storefront up during the grace window and
                # nag daily; only flip to PAST_DUE (which hides the shop) once
                # grace has run out.
                past_by = now - until
                if past_by <= timedelta(days=grace_days):
                    grace += 1
                    self.stdout.write(self.style.WARNING(
                        f"  GRACE  {vendor.name}  (expiré depuis {past_by.days}j, grâce {grace_days}j)"
                    ))
                    if not dry:
                        whatsapp_service.notify_subscription_reminder(vendor, 0, dash)
                else:
                    lapsed += 1
                    self.stdout.write(self.style.ERROR(
                        f"  LAPSE  {vendor.name}  (expiré depuis {past_by.days}j)"
                    ))
                    if not dry:
                        vendor.subscription_status = SubscriptionStatus.PAST_DUE
                        vendor.save(update_fields=["subscription_status", "updated_at"])
                        whatsapp_service.notify_subscription_lapsed(vendor, dash)
            elif days_left <= opts["remind_days"]:
                reminded += 1
                self.stdout.write(f"  remind {vendor.name}  ({days_left}j restants)")
                if not dry:
                    whatsapp_service.notify_subscription_reminder(vendor, days_left, dash)

        self.stdout.write(
            f"reminders: {reminded} · grâce: {grace} · lapses: {lapsed}"
            f"{'  (dry-run)' if dry else ''}"
        )

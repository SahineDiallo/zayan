"""Nightly subscription housekeeping (run from cron):

  - trial (30 days of Dalincor): remind at 7 and 1 days left; when it ends
    unpaid, move the shop to the free plan (Jànq-bi)
  - paid plan: remind when access ends within N days; after the grace period,
    move the shop to the free plan instead of hiding it (it stays online)
  - shops still PAST_DUE from before this rule (lapsed subscriptions, unpaid
    Jànq-bi signups): move them to the free plan
  - subscription payments left PENDING after their Wave checkout expired
    (vendor abandoned the Wave page): checked with Wave, then closed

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
from vendors.models import Vendor, VendorStaffRole
from vendors.plans import FREE_PLAN, SubscriptionStatus
from vendors.services.plan_limits import apply_plan_limits
from vendors.services.subscription import expire_stale_subscription_payments, move_to_free_plan

TRIAL_REMINDER_DAYS = (7, 1)

REMINDED_FLAG_HOURS = 20  # don't re-remind within this window


class Command(BaseCommand):
    help = "Remind vendors (trial, renewal); move ended trials and lapsed subscriptions to the free plan."

    def add_arguments(self, parser):
        parser.add_argument("--remind-days", type=int, default=3)
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **opts):
        from datetime import timedelta

        now = timezone.now()
        dry = opts["dry_run"]
        dash = f"{settings.FRONTEND_URL.rstrip('/')}/vendeur/abonnement"
        grace_days = getattr(settings, "SUBSCRIPTION_GRACE_DAYS", 3)
        reminded = grace = lapsed = trials_ended = 0

        # Before the free plan existed, a lapsed shop was hidden (PAST_DUE), and
        # so was a Jànq-bi signup until its one-time fee was paid. Both move to
        # the free plan; the old Jànq-bi signups never had a subscription, so
        # they get no "not renewed" message.
        for vendor in Vendor.objects.filter(subscription_status=SubscriptionStatus.PAST_DUE):
            lapsed += 1
            self.stdout.write(self.style.ERROR(f"  LAPSE  {vendor.name}  (masquée → offre gratuite)"))
            if not dry:
                was_free = vendor.plan == FREE_PLAN
                limits = move_to_free_plan(vendor)
                if not was_free:
                    whatsapp_service.notify_moved_to_free_plan(
                        vendor, dash, reason="lapsed", suspended=limits["suspended"])

        active_like = (SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING)
        # The free plan is never paid: never reminded, never moved.
        for vendor in Vendor.objects.filter(subscription_status__in=active_like).exclude(plan=FREE_PLAN):
            if vendor.subscription_status == SubscriptionStatus.TRIALING:
                until = vendor.trial_ends_at
                if not until:
                    continue
                if until <= now:
                    trials_ended += 1
                    self.stdout.write(self.style.WARNING(f"  TRIAL  {vendor.name}  (essai terminé → offre gratuite)"))
                    if not dry:
                        limits = move_to_free_plan(vendor)
                        whatsapp_service.notify_moved_to_free_plan(
                            vendor, dash, reason="trial", suspended=limits["suspended"])
                else:
                    days_left = (until - now).days
                    if days_left in TRIAL_REMINDER_DAYS:
                        reminded += 1
                        self.stdout.write(f"  remind {vendor.name}  (essai : {days_left}j restants)")
                        if not dry:
                            whatsapp_service.notify_trial_reminder(vendor, days_left, dash)
                continue

            until = vendor.access_until
            if not until:
                continue
            days_left = (until - now).days
            if until <= now:
                # Expired. Keep the plan during the grace window and nag
                # daily; once grace has run out, move to the free plan.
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
                        f"  LAPSE  {vendor.name}  (expiré depuis {past_by.days}j → offre gratuite)"
                    ))
                    if not dry:
                        limits = move_to_free_plan(vendor)
                        whatsapp_service.notify_moved_to_free_plan(
                            vendor, dash, reason="lapsed", suspended=limits["suspended"])
            elif days_left <= opts["remind_days"]:
                reminded += 1
                self.stdout.write(f"  remind {vendor.name}  ({days_left}j restants)")
                if not dry:
                    whatsapp_service.notify_subscription_reminder(vendor, days_left, dash)

        # Boutiques qui ont plus d'employés actifs que de places (par exemple
        # des employés gardés d'avant la grille) : les derniers ajoutés sont
        # suspendus. Ce passage ne réactive jamais personne.
        over = 0
        for vendor in Vendor.objects.filter(
            staff__role=VendorStaffRole.STAFF, staff__suspended_at__isnull=True,
        ).distinct():
            if dry:
                continue
            over += apply_plan_limits(vendor)["suspended"]
        if over:
            self.stdout.write(self.style.WARNING(f"  SEATS  {over} employé(s) suspendu(s), places dépassées"))

        expired = 0 if dry else expire_stale_subscription_payments(now)
        if expired:
            self.stdout.write(f"  PAY    {expired} paiement(s) d'abonnement abandonné(s) clôturé(s)")

        self.stdout.write(
            f"reminders: {reminded} · grâce: {grace} · lapses: {lapsed} · essais terminés: {trials_ended}"
            f"{'  (dry-run)' if dry else ''}"
        )

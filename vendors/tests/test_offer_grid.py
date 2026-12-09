"""Grille des offres (sous-projet C1) : valeurs servies par GET /api/plans/.

Les attendus reprennent le §3 de la spécification
(zayan-notes/specs/2026-12-05-grille-offres-design.md).
"""
from django.test import TestCase

REMOVED_FEATURES = ("custom_domain", "marketplace_boost", "advanced_analytics", "export", "analytics")


class PlanGridTests(TestCase):
    def setUp(self):
        response = self.client.get("/api/plans/")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.plans = data if isinstance(data, list) else data["results"]

    def column(self, key, sub=None):
        return [p[key][sub] if sub else p[key] for p in self.plans]

    def test_order_and_prices(self):
        self.assertEqual(self.column("code"), ["DIANKH_BI", "LINGUERE", "DALINCOR", "WURUS"])
        self.assertEqual(self.column("price_month"), [0, 7500, 12500, 17500])
        self.assertEqual(self.column("price_year"), [None, 75000, 125000, 175000])
        self.assertEqual(self.column("commission_rate"), [5, 0, 0, 0])
        self.assertEqual(self.column("recommended"), [False, False, True, False])
        self.assertEqual(self.column("billing"), ["FREE", "RECURRING", "RECURRING", "RECURRING"])

    def test_limits(self):
        self.assertEqual(self.column("limits", "products"), [30, 150, 500, None])
        self.assertEqual(self.column("limits", "staff_seats"), [0, 1, 3, 10])
        self.assertEqual(self.column("limits", "stock_locations"), [1, 1, 3, None])
        self.assertEqual(self.column("limits", "assistant_messages"), [50, 300, 1000, None])
        self.assertEqual(self.column("limits", "banners"), [1, 2, 5, None])
        self.assertEqual(self.column("limits", "featured_products"), [0, 3, 6, None])
        self.assertEqual(self.column("limits", "testimonials"), [0, 0, 3, None])
        self.assertEqual(self.column("limits", "storefront_themes"), [
            ["KARITE", "TERANGA"], ["KARITE", "BISSAP", "TERANGA", "THIOURAYE"],
            ["KARITE", "BISSAP", "SALOUM", "TERANGA", "THIOURAYE"], ["KARITE", "BISSAP", "SALOUM", "TERANGA", "THIOURAYE"],
        ])

    def test_features(self):
        self.assertEqual(self.column("features", "pos"), [False, True, True, True])
        self.assertEqual(self.column("features", "clients_page"), [False, True, True, True])
        self.assertEqual(self.column("features", "invoicing"), [False, True, True, True])
        self.assertEqual(self.column("features", "expenses"), [False, False, True, True])
        self.assertEqual(self.column("features", "wave_only"), [True, False, False, False])
        self.assertEqual(self.column("features", "priority_support"), [False, False, False, True])
        for plan in self.plans:
            for key in REMOVED_FEATURES:
                self.assertNotIn(key, plan["features"], f"{plan['code']} annonce encore {key}")

    def test_trial(self):
        self.assertEqual(set(self.column("trial_plan")), {"DALINCOR"})
        self.assertEqual(set(self.column("trial_days")), {30})

    def test_audience_highlights_comparison(self):
        for plan in self.plans:
            self.assertTrue(plan["audience"])
            self.assertTrue(4 <= len(plan["highlights"]) <= 5, plan["code"])
            self.assertFalse(any(h.startswith("Tout ") for h in plan["highlights"]), plan["code"])
        labels = [[row["label"] for row in plan["comparison"]] for plan in self.plans]
        self.assertTrue(all(lbl == labels[0] for lbl in labels))
        self.assertGreaterEqual(len(labels[0]), 10)

    def test_comparaison_compte_les_themes(self):
        site = [next(row["value"] for row in plan["comparison"] if row["label"] == "Site de boutique")
                for plan in self.plans]
        self.assertEqual(site, ["2 thèmes", "4 thèmes", "5 thèmes", "5 thèmes"])


# --- Cycle d'abonnement (spec §5) -------------------------------------------

from datetime import timedelta  # noqa: E402
from decimal import Decimal  # noqa: E402
from io import StringIO  # noqa: E402
from unittest.mock import MagicMock, patch  # noqa: E402

from django.conf import settings  # noqa: E402
from django.core.management import call_command  # noqa: E402
from django.utils import timezone  # noqa: E402
from rest_framework.test import APITestCase  # noqa: E402

from catalog.models import CommissionEntry, CommissionSource, CommissionStatus  # noqa: E402
from catalog.tests.factories import make_order, make_product, make_user, make_vendor, make_vendor_owner  # noqa: E402
from vendors.models import SubscriptionPayment, Vendor  # noqa: E402
from vendors.plans import FREE_PLAN, TRIAL_PLAN, SubscriptionStatus, VendorPlan  # noqa: E402
from vendors.services.subscription import add_period, apply_subscription_result  # noqa: E402

CHECK_WHATSAPP = "vendors.management.commands.check_subscriptions.whatsapp_service"


class SubscriptionCycleTests(APITestCase):
    def setUp(self):
        self.now = timezone.now()

    def shop(self, **fields):
        vendor = make_vendor()
        vendor.whatsapp_number = "771234567"
        for key, value in fields.items():
            setattr(vendor, key, value)
        vendor.save()
        return vendor

    def as_owner(self, vendor):
        self.client.force_authenticate(make_vendor_owner(vendor))

    def run_check(self):
        with patch(CHECK_WHATSAPP) as whatsapp:
            call_command("check_subscriptions", stdout=StringIO())
        return whatsapp

    @staticmethod
    def calls_for(mock, vendor):
        return [c for c in mock.call_args_list if c.args and getattr(c.args[0], "pk", None) == vendor.pk]

    # Inscription
    def test_signup_starts_trial_plan_whatever_plan_is_sent(self):
        self.client.force_authenticate(make_user())
        r = self.client.post("/api/vendors/", {
            "name": "Awa Beauté", "wave_number": "771234567", "whatsapp_number": "771234567", "plan": "WURUS",
        }, format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        vendor = Vendor.objects.get(name="Awa Beauté")
        self.assertEqual(vendor.plan, TRIAL_PLAN)
        self.assertEqual(vendor.subscription_status, SubscriptionStatus.TRIALING)
        self.assertAlmostEqual((vendor.trial_ends_at - timezone.now()).total_seconds(), 30 * 86400, delta=300)
        self.assertEqual(vendor.commission_rate, 0)

    # Tâche quotidienne
    def test_trial_end_moves_to_free_plan(self):
        vendor = self.shop(plan=TRIAL_PLAN, subscription_status=SubscriptionStatus.TRIALING,
                           trial_ends_at=self.now - timedelta(days=1))
        whatsapp = self.run_check()
        vendor.refresh_from_db()
        self.assertEqual(vendor.plan, FREE_PLAN)
        self.assertEqual(vendor.subscription_status, SubscriptionStatus.ACTIVE)
        self.assertEqual(vendor.commission_rate, 5)
        self.assertIsNone(vendor.trial_ends_at)
        calls = self.calls_for(whatsapp.notify_moved_to_free_plan, vendor)
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0].kwargs.get("reason"), "trial")

    def test_trial_reminders_at_seven_and_one_day(self):
        for days, expected in ((7, True), (1, True), (5, False)):
            with self.subTest(days=days):
                vendor = self.shop(plan=TRIAL_PLAN, subscription_status=SubscriptionStatus.TRIALING,
                                   trial_ends_at=self.now + timedelta(days=days, hours=1))
                whatsapp = self.run_check()
                self.assertEqual(bool(self.calls_for(whatsapp.notify_trial_reminder, vendor)), expected)
                self.assertFalse(self.calls_for(whatsapp.notify_subscription_reminder, vendor))

    def test_lapsed_subscription_moves_to_free_plan(self):
        grace = getattr(settings, "SUBSCRIPTION_GRACE_DAYS", 3)
        vendor = self.shop(plan=VendorPlan.LINGUERE, subscription_status=SubscriptionStatus.ACTIVE,
                           paid_until=self.now - timedelta(days=grace + 1))
        whatsapp = self.run_check()
        vendor.refresh_from_db()
        self.assertEqual(vendor.plan, FREE_PLAN)
        self.assertEqual(vendor.subscription_status, SubscriptionStatus.ACTIVE)
        self.assertEqual(vendor.commission_rate, 5)
        self.assertIsNone(vendor.paid_until)
        calls = self.calls_for(whatsapp.notify_moved_to_free_plan, vendor)
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0].kwargs.get("reason"), "lapsed")

    def test_past_due_shop_moves_to_free_plan(self):
        vendor = self.shop(plan=VendorPlan.DALINCOR, subscription_status=SubscriptionStatus.PAST_DUE,
                           paid_until=self.now - timedelta(days=30))
        self.run_check()
        vendor.refresh_from_db()
        self.assertEqual((vendor.plan, vendor.subscription_status), (FREE_PLAN, SubscriptionStatus.ACTIVE))

    def test_unpaid_old_free_plan_signup_becomes_visible(self):
        # Avant C1, une inscription Jànq-bi restait PAST_DUE (masquée) jusqu'au
        # paiement de l'inscription : elle doit passer ACTIVE, sans message de
        # non-renouvellement (elle n'a jamais eu d'abonnement).
        vendor = self.shop(plan=FREE_PLAN, subscription_status=SubscriptionStatus.PAST_DUE)
        whatsapp = self.run_check()
        vendor.refresh_from_db()
        self.assertEqual((vendor.plan, vendor.subscription_status), (FREE_PLAN, SubscriptionStatus.ACTIVE))
        self.assertEqual(float(vendor.commission_rate), 5)
        self.assertFalse(self.calls_for(whatsapp.notify_moved_to_free_plan, vendor))

    def test_grace_keeps_plan_and_reminds(self):
        vendor = self.shop(plan=VendorPlan.LINGUERE, subscription_status=SubscriptionStatus.ACTIVE,
                           paid_until=self.now - timedelta(days=1))
        whatsapp = self.run_check()
        vendor.refresh_from_db()
        self.assertEqual(vendor.plan, VendorPlan.LINGUERE)
        self.assertTrue(self.calls_for(whatsapp.notify_subscription_reminder, vendor))

    def test_free_plan_without_dates_untouched(self):
        vendor = self.shop(plan=FREE_PLAN, subscription_status=SubscriptionStatus.ACTIVE, commission_rate=5)
        whatsapp = self.run_check()
        vendor.refresh_from_db()
        self.assertEqual((vendor.plan, vendor.subscription_status), (FREE_PLAN, SubscriptionStatus.ACTIVE))
        self.assertFalse(any(self.calls_for(m, vendor) for m in (
            whatsapp.notify_moved_to_free_plan, whatsapp.notify_trial_reminder, whatsapp.notify_subscription_reminder)))

    # Choisir une offre
    def test_choose_lower_plan_during_trial(self):
        vendor = self.shop(plan=TRIAL_PLAN, subscription_status=SubscriptionStatus.TRIALING,
                           trial_ends_at=self.now + timedelta(days=10))
        self.as_owner(vendor)
        r = self.client.post("/api/subscription/request-upgrade/", {"plan": VendorPlan.LINGUERE}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        vendor.refresh_from_db()
        self.assertEqual(vendor.pending_plan, VendorPlan.LINGUERE)

    def test_choose_plan_from_free_plan(self):
        vendor = self.shop(plan=FREE_PLAN, subscription_status=SubscriptionStatus.ACTIVE, commission_rate=5)
        self.as_owner(vendor)
        r = self.client.post("/api/subscription/request-upgrade/", {"plan": VendorPlan.WURUS}, format="json")
        self.assertEqual(r.status_code, 200, r.content)

    def test_paid_plan_keeps_upgrade_rule(self):
        vendor = self.shop(plan=VendorPlan.LINGUERE, subscription_status=SubscriptionStatus.ACTIVE,
                           paid_until=self.now + timedelta(days=10))
        self.as_owner(vendor)
        r = self.client.post("/api/subscription/request-upgrade/", {"plan": VendorPlan.LINGUERE}, format="json")
        self.assertEqual(r.status_code, 400)

    # Payer
    def test_payment_during_trial_starts_at_trial_end(self):
        trial_end = self.now + timedelta(days=20)
        vendor = self.shop(plan=TRIAL_PLAN, subscription_status=SubscriptionStatus.TRIALING,
                           trial_ends_at=trial_end, pending_plan=VendorPlan.LINGUERE)
        payment = SubscriptionPayment.objects.create(
            vendor=vendor, plan=VendorPlan.LINGUERE, billing_period="MONTH", amount=7500)
        apply_subscription_result(payment, {"payment_status": "succeeded"}, source="test")
        vendor.refresh_from_db()
        payment.refresh_from_db()
        self.assertEqual(payment.period_start, vendor.trial_ends_at)
        self.assertEqual(vendor.paid_until, add_period(vendor.trial_ends_at, "MONTH"))
        self.assertEqual(vendor.plan, VendorPlan.LINGUERE)
        self.assertEqual(vendor.subscription_status, SubscriptionStatus.ACTIVE)
        self.assertEqual(vendor.commission_rate, 0)

    def test_payment_from_free_plan_drops_commission(self):
        vendor = self.shop(plan=FREE_PLAN, subscription_status=SubscriptionStatus.ACTIVE,
                           commission_rate=5, pending_plan=VendorPlan.WURUS)
        payment = SubscriptionPayment.objects.create(
            vendor=vendor, plan=VendorPlan.WURUS, billing_period="MONTH", amount=17500)
        apply_subscription_result(payment, {"payment_status": "succeeded"}, source="test")
        vendor.refresh_from_db()
        self.assertEqual((vendor.plan, vendor.commission_rate), (VendorPlan.WURUS, 0))

    def test_cannot_pay_free_plan_without_choosing(self):
        vendor = self.shop(plan=FREE_PLAN, subscription_status=SubscriptionStatus.ACTIVE, commission_rate=5)
        self.as_owner(vendor)
        r = self.client.post("/api/subscription/pay/", {}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("Choisissez", r.json()["detail"])

    def test_pay_chosen_plan_yearly_from_free_plan(self):
        vendor = self.shop(plan=FREE_PLAN, subscription_status=SubscriptionStatus.ACTIVE,
                           commission_rate=5, pending_plan=VendorPlan.WURUS)
        self.as_owner(vendor)
        fake = MagicMock(wave_launch_url="https://pay.wave.com/x", id="p1")
        with patch("vendors.services.subscription.create_subscription_checkout", return_value=fake) as checkout:
            r = self.client.post("/api/subscription/pay/", {"billing_period": "YEAR"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(checkout.call_args.args[1], "YEAR")

    # Commission du mois
    def test_state_shows_month_commission(self):
        vendor = self.shop(plan=FREE_PLAN, subscription_status=SubscriptionStatus.ACTIVE, commission_rate=5)
        self.as_owner(vendor)
        product = make_product(vendor)
        for amount, days_ago in (("500", 0), ("800", 45)):
            order = make_order(vendors_products=[(product, 1)])
            entry = CommissionEntry.objects.create(
                vendor=vendor, order=order, basis_amount=Decimal("10000"), rate=Decimal("5"),
                amount=Decimal(amount), source=CommissionSource.ESCROW, status=CommissionStatus.COLLECTED)
            CommissionEntry.objects.filter(pk=entry.pk).update(created_at=self.now - timedelta(days=days_ago))
        r = self.client.get("/api/subscription/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["commission"]["month_total"], 500)

"""C2, tâche 4 : montée immédiate au prorata, descente programmée avec aperçu."""
import math
from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.tests.factories import make_product, make_user, make_vendor, make_vendor_owner
from vendors.models import SubscriptionPayment, SubscriptionPaymentKind, VendorStaff, VendorStaffRole
from vendors.plans import FREE_PLAN, SubscriptionStatus, VendorPlan, plan_price
from vendors.services.subscription import (
    apply_subscription_result,
    create_subscription_checkout,
    create_upgrade_checkout,
    prorated_upgrade_amount,
)

WAVE = "catalog.services.wave.create_checkout_session"
SESSION = {"id": "cos-test", "wave_launch_url": "https://pay.wave.com/x", "when_expires": None}
SIDE_EFFECTS = ("vendors.services.subscription.whatsapp_service",
                "vendors.services.subscription.sweep_subscription_revenue")


def hundred_up(value):
    return max(100, math.ceil(value / 100) * 100)


def diff(target, current, period="MONTH"):
    return plan_price(target, period) - plan_price(current, period)


class UpgradeDowngradeTests(APITestCase):
    def setUp(self):
        self.now = timezone.now()

    def paid_shop(self, plan, *, start, end, period="MONTH"):
        vendor = make_vendor(plan=plan)
        vendor.subscription_status = SubscriptionStatus.ACTIVE
        vendor.plan_billing_period = period
        vendor.paid_until = end
        vendor.save()
        SubscriptionPayment.objects.create(
            vendor=vendor, plan=plan, billing_period=period, amount=int(plan_price(plan, period)),
            status="COMPLETED", period_start=start, period_end=end, paid_at=start,
        )
        self.owner = make_vendor_owner(vendor)
        return vendor

    def half_paid(self, plan, period="MONTH"):
        return self.paid_shop(plan, start=self.now - timedelta(days=15), end=self.now + timedelta(days=15),
                              period=period)

    def settle(self, payment):
        with patch(SIDE_EFFECTS[0]) as whatsapp, patch(SIDE_EFFECTS[1]):
            apply_subscription_result(payment, {"payment_status": "succeeded"}, source="test")
        return whatsapp

    # Montant
    def test_monthly_amount_is_prorated_and_rounded(self):
        vendor = self.half_paid(VendorPlan.LINGUERE)
        self.assertEqual(prorated_upgrade_amount(vendor, VendorPlan.DALINCOR, now=self.now), 2500)
        vendor = self.paid_shop(VendorPlan.LINGUERE, start=self.now - timedelta(days=20),
                                end=self.now + timedelta(days=10))
        # 5 000 × 1/3 = 1 666,67 → 1 700
        self.assertEqual(prorated_upgrade_amount(vendor, VendorPlan.DALINCOR, now=self.now), 1700)

    def test_yearly_amount_uses_the_year(self):
        vendor = self.paid_shop(VendorPlan.LINGUERE, start=self.now - timedelta(days=100),
                                end=self.now + timedelta(days=100), period="YEAR")
        expected = hundred_up(diff(VendorPlan.DALINCOR, VendorPlan.LINGUERE, "YEAR") / 2)
        self.assertEqual(prorated_upgrade_amount(vendor, VendorPlan.DALINCOR, now=self.now), expected)

    def test_a_few_minutes_left_costs_the_minimum(self):
        end = self.now + timedelta(minutes=5)
        vendor = self.paid_shop(VendorPlan.LINGUERE, start=end - timedelta(days=30), end=end)
        self.assertEqual(prorated_upgrade_amount(vendor, VendorPlan.DALINCOR, now=self.now), 100)

    def test_early_renewal_bills_every_remaining_day(self):
        # Renouvelée 20 jours avant l'échéance : 40 jours payés restent, sur
        # une période de 30 ; la différence se paie pour les 40 jours.
        vendor = self.paid_shop(VendorPlan.LINGUERE, start=self.now + timedelta(days=10),
                                end=self.now + timedelta(days=40))
        expected = hundred_up(diff(VendorPlan.DALINCOR, VendorPlan.LINGUERE) * 40 / 30)
        self.assertEqual(prorated_upgrade_amount(vendor, VendorPlan.DALINCOR, now=self.now), expected)

    # Paiement de la montée
    @patch(WAVE, return_value=SESSION)
    def test_upgrade_endpoint_starts_a_prorated_checkout(self, _wave):
        vendor = self.half_paid(VendorPlan.LINGUERE)
        self.client.force_authenticate(self.owner)
        r = self.client.post("/api/subscription/upgrade/", {"plan": VendorPlan.DALINCOR}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["amount"], 2500)
        self.assertEqual(r.json()["wave_launch_url"], SESSION["wave_launch_url"])
        payment = SubscriptionPayment.objects.get(pk=r.json()["payment_id"])
        self.assertEqual(payment.kind, SubscriptionPaymentKind.UPGRADE)
        self.assertEqual(payment.plan, VendorPlan.DALINCOR)
        self.assertEqual(payment.period_end, vendor.paid_until)

    @patch(WAVE, return_value=SESSION)
    def test_paid_upgrade_applies_now_and_keeps_the_end_date(self, _wave):
        vendor = self.half_paid(VendorPlan.DALINCOR)
        vendor.pending_plan = VendorPlan.LINGUERE
        vendor.save()
        paid_until = vendor.paid_until
        payment = create_upgrade_checkout(vendor, VendorPlan.WURUS)
        whatsapp = self.settle(payment)
        vendor.refresh_from_db()
        self.assertEqual(vendor.plan, VendorPlan.WURUS)
        self.assertEqual(vendor.paid_until, paid_until)
        self.assertIsNone(vendor.pending_plan)
        self.assertEqual(vendor.commission_rate, 0)
        self.assertEqual(whatsapp.notify_subscription_active.call_count, 1)
        # Webhook rejoué : rien ne bouge une deuxième fois.
        whatsapp = self.settle(SubscriptionPayment.objects.get(pk=payment.pk))
        vendor.refresh_from_db()
        self.assertEqual(vendor.paid_until, paid_until)
        self.assertEqual(whatsapp.notify_subscription_active.call_count, 0)

    @patch(WAVE, return_value=SESSION)
    def test_second_upgrade_reads_the_period_payment(self, _wave):
        vendor = self.half_paid(VendorPlan.LINGUERE)
        self.settle(create_upgrade_checkout(vendor, VendorPlan.DALINCOR))
        vendor.refresh_from_db()
        expected = hundred_up(diff(VendorPlan.WURUS, VendorPlan.DALINCOR) / 2)
        self.assertEqual(prorated_upgrade_amount(vendor, VendorPlan.WURUS, now=self.now), expected)

    def test_upgrade_refused_outside_a_running_paid_period(self):
        free = make_vendor(plan=FREE_PLAN)
        trial = make_vendor(plan=VendorPlan.DALINCOR)
        trial.subscription_status = SubscriptionStatus.TRIALING
        trial.trial_ends_at = self.now + timedelta(days=10)
        trial.save()
        grace = self.paid_shop(VendorPlan.LINGUERE, start=self.now - timedelta(days=31),
                               end=self.now - timedelta(days=1))
        for vendor in (free, trial, grace):
            self.client.force_authenticate(make_vendor_owner(vendor))
            r = self.client.post("/api/subscription/upgrade/", {"plan": VendorPlan.WURUS}, format="json")
            self.assertEqual(r.status_code, 400, (vendor.plan, r.content))

    def test_upgrade_refused_to_a_lower_plan(self):
        self.half_paid(VendorPlan.DALINCOR)
        self.client.force_authenticate(self.owner)
        r = self.client.post("/api/subscription/upgrade/", {"plan": VendorPlan.LINGUERE}, format="json")
        self.assertEqual(r.status_code, 400, r.content)

    # Descente
    @patch(WAVE, return_value=SESSION)
    def test_downgrade_waits_for_the_paid_renewal(self, _wave):
        vendor = self.half_paid(VendorPlan.DALINCOR)
        self.client.force_authenticate(self.owner)
        r = self.client.post("/api/subscription/request-upgrade/", {"plan": VendorPlan.LINGUERE}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        vendor.refresh_from_db()
        self.assertEqual(vendor.pending_plan, VendorPlan.LINGUERE)
        self.assertEqual(vendor.plan, VendorPlan.DALINCOR)
        renewal = create_subscription_checkout(vendor, "MONTH", is_renewal=True)
        self.assertEqual(renewal.amount, plan_price(VendorPlan.LINGUERE, "MONTH"))
        self.settle(renewal)
        vendor.refresh_from_db()
        self.assertEqual(vendor.plan, VendorPlan.LINGUERE)

    def test_request_upgrade_to_higher_plan_points_to_immediate_upgrade(self):
        vendor = self.half_paid(VendorPlan.LINGUERE)
        self.client.force_authenticate(self.owner)
        r = self.client.post("/api/subscription/request-upgrade/", {"plan": VendorPlan.DALINCOR}, format="json")
        self.assertEqual(r.status_code, 400, r.content)
        vendor.refresh_from_db()
        self.assertIsNone(vendor.pending_plan)

    def test_preview_lists_what_will_be_over(self):
        vendor = self.half_paid(VendorPlan.DALINCOR)
        for _ in range(3):
            VendorStaff.objects.create(vendor=vendor, user=make_user(), role=VendorStaffRole.STAFF)
        for _ in range(200):
            make_product(vendor)
        self.client.force_authenticate(self.owner)
        r = self.client.get("/api/subscription/preview/", {"plan": VendorPlan.LINGUERE})
        self.assertEqual(r.status_code, 200, r.content)
        body = r.json()
        self.assertEqual((body["plan"], body["plan_name"]), (VendorPlan.LINGUERE, "Lingeer"))
        items = {item["key"]: item for item in body["items"]}
        self.assertEqual(items["staff_seats"], {"key": "staff_seats", "label": "Employés", "used": 3, "limit": 1,
                                                "effect": "3 pour 1 place, 2 seront suspendus"})
        self.assertEqual(items["products"], {"key": "products", "label": "Produits", "used": 200, "limit": 150,
                                             "effect": "200 pour 150, vous ne pourrez plus en ajouter"})
        self.assertEqual(items["expenses"]["label"], "Dépenses")
        self.assertEqual(items["expenses"]["effect"], "lecture seule")
        self.assertNotIn("pos", items)

    # État
    def test_state_offers_upgrade_quotes_only_during_a_paid_period(self):
        self.half_paid(VendorPlan.LINGUERE)
        self.client.force_authenticate(self.owner)
        quotes = self.client.get("/api/subscription/").json()["upgrade_quotes"]
        self.assertEqual(set(quotes), {VendorPlan.DALINCOR, VendorPlan.WURUS})
        self.assertEqual(quotes[VendorPlan.DALINCOR], {"amount": 2500, "days_left": 15})
        free = make_vendor(plan=FREE_PLAN)
        self.client.force_authenticate(make_vendor_owner(free))
        self.assertEqual(self.client.get("/api/subscription/").json()["upgrade_quotes"], {})

"""Plan upgrades — queued via /api/subscription/request-upgrade/, applied
only on the next successful renewal payment (no proration). Only a strictly
higher tier on the recurring ladder (Lingeer -> Dalincor -> Wurus) is
offered; Diankh Bi (one-time fee + commission) is a different billing model
entirely and is excluded from this flow."""
from unittest.mock import patch

from django.utils import timezone
from rest_framework.test import APITestCase

from vendors.models import SubscriptionPayment, SubscriptionStatus, Vendor
from vendors.plans import VendorPlan, is_recurring_upgrade
from vendors.services.subscription import apply_subscription_result, create_subscription_checkout
from catalog.tests.factories import make_vendor, make_vendor_owner


def _mock_session(amount=None):
    return {"id": "cos-test", "wave_launch_url": "https://pay.wave.com/x", "when_expires": None}


class PlanRankTests(APITestCase):
    def test_dalincor_is_upgrade_from_linguere(self):
        self.assertTrue(is_recurring_upgrade(VendorPlan.LINGUERE, VendorPlan.DALINCOR))

    def test_wurus_is_upgrade_from_dalincor(self):
        self.assertTrue(is_recurring_upgrade(VendorPlan.DALINCOR, VendorPlan.WURUS))

    def test_linguere_is_not_upgrade_from_dalincor(self):
        self.assertFalse(is_recurring_upgrade(VendorPlan.DALINCOR, VendorPlan.LINGUERE))

    def test_same_plan_is_not_an_upgrade(self):
        self.assertFalse(is_recurring_upgrade(VendorPlan.DALINCOR, VendorPlan.DALINCOR))

    def test_diankh_bi_is_never_an_upgrade_target_or_source(self):
        self.assertFalse(is_recurring_upgrade(VendorPlan.LINGUERE, VendorPlan.DIANKH_BI))
        self.assertFalse(is_recurring_upgrade(VendorPlan.DIANKH_BI, VendorPlan.WURUS))


class RequestUpgradeEndpointTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.vendor.plan = VendorPlan.LINGUERE
        self.vendor.subscription_status = SubscriptionStatus.ACTIVE
        self.vendor.paid_until = timezone.now() + timezone.timedelta(days=10)
        self.vendor.save()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def in_grace(self):
        # Échéance passée : la montée attend le paiement du renouvellement
        # (pendant une période en cours, elle passe par /upgrade/, au prorata).
        self.vendor.paid_until = timezone.now() - timezone.timedelta(days=1)
        self.vendor.save(update_fields=["paid_until"])

    def test_owner_can_queue_an_upgrade(self):
        self.in_grace()
        r = self.client.post("/api/subscription/request-upgrade/", {"plan": VendorPlan.DALINCOR}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["pending_plan"], VendorPlan.DALINCOR)
        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.pending_plan, VendorPlan.DALINCOR)
        # Current plan must NOT change yet — only queued.
        self.assertEqual(self.vendor.plan, VendorPlan.LINGUERE)

    def test_downgrade_is_queued_for_the_renewal(self):
        self.vendor.plan = VendorPlan.WURUS
        self.vendor.save(update_fields=["plan"])
        r = self.client.post("/api/subscription/request-upgrade/", {"plan": VendorPlan.LINGUERE}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.pending_plan, VendorPlan.LINGUERE)
        self.assertEqual(self.vendor.plan, VendorPlan.WURUS)

    def test_diankh_bi_target_is_rejected(self):
        r = self.client.post("/api/subscription/request-upgrade/", {"plan": VendorPlan.DIANKH_BI}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_invalid_plan_code_is_rejected(self):
        r = self.client.post("/api/subscription/request-upgrade/", {"plan": "NOT_A_PLAN"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_non_owner_staff_cannot_queue_upgrade(self):
        from vendors.models import VendorStaff, VendorStaffRole
        from catalog.tests.factories import make_user
        staff_user = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF)
        self.client.force_authenticate(staff_user)
        r = self.client.post("/api/subscription/request-upgrade/", {"plan": VendorPlan.DALINCOR}, format="json")
        self.assertEqual(r.status_code, 403)

    def test_cancel_pending_upgrade(self):
        self.vendor.pending_plan = VendorPlan.DALINCOR
        self.vendor.save(update_fields=["pending_plan"])
        r = self.client.post("/api/subscription/cancel-pending-upgrade/")
        self.assertEqual(r.status_code, 200, r.content)
        self.vendor.refresh_from_db()
        self.assertIsNone(self.vendor.pending_plan)

    def test_subscription_state_reflects_pending_plan(self):
        self.in_grace()
        self.client.post("/api/subscription/request-upgrade/", {"plan": VendorPlan.WURUS}, format="json")
        r = self.client.get("/api/subscription/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["pending_plan"], VendorPlan.WURUS)
        self.assertEqual(r.data["pending_plan_name"], "Wurus")


class UpgradeCheckoutPricingTests(APITestCase):
    """The next checkout after an upgrade is queued must charge the NEW
    plan's price, not the current one — this is the only thing standing in
    for proration, so getting it wrong means undercharging or overcharging
    a real vendor."""

    def setUp(self):
        self.vendor = make_vendor()
        self.vendor.plan = VendorPlan.LINGUERE
        self.vendor.subscription_status = SubscriptionStatus.ACTIVE
        self.vendor.paid_until = timezone.now() + timezone.timedelta(days=5)
        self.vendor.save()

    @patch("catalog.services.wave.create_checkout_session")
    def test_checkout_uses_current_plan_price_with_no_pending_upgrade(self, mock_cs):
        mock_cs.return_value = _mock_session()
        payment = create_subscription_checkout(self.vendor, "MONTH")
        self.assertEqual(payment.plan, VendorPlan.LINGUERE)
        self.assertEqual(payment.amount, 7500)

    @patch("catalog.services.wave.create_checkout_session")
    def test_checkout_uses_pending_plan_price_when_upgrade_queued(self, mock_cs):
        mock_cs.return_value = _mock_session()
        self.vendor.pending_plan = VendorPlan.DALINCOR
        self.vendor.save(update_fields=["pending_plan"])

        payment = create_subscription_checkout(self.vendor, "MONTH")
        self.assertEqual(payment.plan, VendorPlan.DALINCOR)
        self.assertEqual(payment.amount, 12500)
        # Vendor's actual plan must still be untouched until payment succeeds.
        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.plan, VendorPlan.LINGUERE)


class UpgradeAppliedOnPaymentTests(APITestCase):
    """apply_subscription_result is what actually flips vendor.plan — only
    when the completed payment's plan matches the queued pending_plan."""

    def setUp(self):
        self.vendor = make_vendor()
        self.vendor.plan = VendorPlan.LINGUERE
        self.vendor.pending_plan = VendorPlan.DALINCOR
        self.vendor.subscription_status = SubscriptionStatus.ACTIVE
        self.vendor.paid_until = timezone.now() + timezone.timedelta(days=3)
        self.vendor.save()

    def _make_payment(self, plan, billing_period="MONTH", amount=12500):
        return SubscriptionPayment.objects.create(
            vendor=self.vendor, plan=plan, billing_period=billing_period, amount=amount,
        )

    def test_successful_payment_at_pending_plan_price_applies_upgrade(self):
        payment = self._make_payment(VendorPlan.DALINCOR)
        apply_subscription_result(payment, {"payment_status": "succeeded"}, source="test")

        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.plan, VendorPlan.DALINCOR)
        self.assertIsNone(self.vendor.pending_plan)
        self.assertEqual(self.vendor.subscription_status, SubscriptionStatus.ACTIVE)

    def test_paid_until_still_extends_correctly_on_upgrade(self):
        before = self.vendor.paid_until
        payment = self._make_payment(VendorPlan.DALINCOR)
        apply_subscription_result(payment, {"payment_status": "succeeded"}, source="test")

        self.vendor.refresh_from_db()
        self.assertGreater(self.vendor.paid_until, before)

    def test_payment_at_old_plan_price_does_not_apply_pending_upgrade(self):
        """Defensive: even if somehow a payment came in tagged with the OLD
        plan while an upgrade is queued, the vendor must not be silently
        switched — only an exact match on the queued pending_plan applies."""
        payment = self._make_payment(VendorPlan.LINGUERE, amount=7500)
        apply_subscription_result(payment, {"payment_status": "succeeded"}, source="test")

        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.plan, VendorPlan.LINGUERE)
        self.assertEqual(self.vendor.pending_plan, VendorPlan.DALINCOR)  # still queued

    def test_failed_payment_does_not_apply_upgrade(self):
        payment = self._make_payment(VendorPlan.DALINCOR)
        apply_subscription_result(payment, {"payment_status": "failed"}, source="test")

        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.plan, VendorPlan.LINGUERE)
        self.assertEqual(self.vendor.pending_plan, VendorPlan.DALINCOR)  # still queued, unpaid

    def test_no_pending_upgrade_payment_does_not_touch_plan(self):
        self.vendor.pending_plan = None
        self.vendor.save(update_fields=["pending_plan"])
        payment = self._make_payment(VendorPlan.LINGUERE, amount=7500)
        apply_subscription_result(payment, {"payment_status": "succeeded"}, source="test")

        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.plan, VendorPlan.LINGUERE)
        self.assertIsNone(self.vendor.pending_plan)

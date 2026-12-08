"""Paiements d'abonnement abandonnés : une session Wave non payée expire au
bout de 30 min ; le paiement ne doit pas rester « En attente » à vie."""
from unittest.mock import patch

from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.services import wave
from catalog.tests.factories import make_vendor
from vendors.models import SubscriptionPayment, SubscriptionPaymentStatus
from vendors.plans import VendorPlan
from vendors.services.subscription import STALE_PENDING_AFTER, expire_stale_subscription_payments


class ExpireStaleSubscriptionPaymentsTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.now = timezone.now()

    def _payment(self, *, session_id="cos-test", expires_in=None, age=None):
        p = SubscriptionPayment.objects.create(
            vendor=self.vendor, plan=VendorPlan.DALINCOR, billing_period="MONTH", amount=12500,
            wave_checkout_session_id=session_id,
            wave_checkout_expires_at=(self.now + expires_in) if expires_in is not None else None,
        )
        if age is not None:
            SubscriptionPayment.objects.filter(pk=p.pk).update(created_at=self.now - age)
        return p

    def _status(self, p):
        p.refresh_from_db()
        return p.status

    @patch.object(wave, "get_checkout_session",
                  return_value={"checkout_status": "expired", "payment_status": "processing"})
    def test_expired_wave_session_is_cancelled(self, _):
        p = self._payment(expires_in=-timezone.timedelta(hours=1))
        self.assertEqual(expire_stale_subscription_payments(self.now), 1)
        self.assertEqual(self._status(p), SubscriptionPaymentStatus.CANCELLED)

    @patch.object(wave, "get_checkout_session",
                  return_value={"checkout_status": "complete", "payment_status": "succeeded",
                                "transaction_id": "T1"})
    def test_paid_session_whose_webhook_was_lost_is_completed_not_cancelled(self, _):
        p = self._payment(expires_in=-timezone.timedelta(hours=1))
        with patch("vendors.services.subscription.whatsapp_service"), \
                patch("vendors.services.subscription.sweep_subscription_revenue"):
            self.assertEqual(expire_stale_subscription_payments(self.now), 0)
        self.assertEqual(self._status(p), SubscriptionPaymentStatus.COMPLETED)

    @patch.object(wave, "get_checkout_session", side_effect=wave.WaveError("timeout", "Wave injoignable"))
    def test_wave_unreachable_leaves_payment_pending(self, _):
        p = self._payment(expires_in=-timezone.timedelta(hours=1))
        self.assertEqual(expire_stale_subscription_payments(self.now), 0)
        self.assertEqual(self._status(p), SubscriptionPaymentStatus.PENDING)

    @patch.object(wave, "get_checkout_session")
    def test_open_session_is_left_alone(self, get_session):
        p = self._payment(expires_in=timezone.timedelta(minutes=20))
        self.assertEqual(expire_stale_subscription_payments(self.now), 0)
        get_session.assert_not_called()
        self.assertEqual(self._status(p), SubscriptionPaymentStatus.PENDING)

    def test_payment_without_wave_session_is_cancelled_once_old(self):
        old = self._payment(session_id="", age=STALE_PENDING_AFTER + timezone.timedelta(minutes=1))
        fresh = self._payment(session_id="", age=timezone.timedelta(minutes=5))
        self.assertEqual(expire_stale_subscription_payments(self.now), 1)
        self.assertEqual(self._status(old), SubscriptionPaymentStatus.CANCELLED)
        self.assertEqual(self._status(fresh), SubscriptionPaymentStatus.PENDING)

"""sweep_subscription_revenue moves a completed subscription payment out of
the shared Wave wallet to Zayan's own number — a real Wave PAYOUT (not a
checkout), so Wave deducts its own transfer fee from the wallet on top of
whatever receive_amount is requested. receive_amount is reduced by
WAVE_PAYOUT_FEE_RATE so the wallet is debited ~exactly the subscription
price instead of price + fee."""
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase, override_settings

from catalog.tests.factories import make_vendor
from vendors.models import SubscriptionPayment, SubscriptionPaymentStatus
from vendors.services.subscription import sweep_subscription_revenue


@override_settings(WAVE_PAYOUT_FEE_RATE=Decimal("0.01"), ZAYAN_SUBSCRIPTION_PAYOUT_MSISDN="761786151")
class SweepSubscriptionRevenueTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()

    def _payment(self, amount=12500):
        return SubscriptionPayment.objects.create(
            vendor=self.vendor, plan="LINGUERE", billing_period="MONTH", amount=amount,
            status=SubscriptionPaymentStatus.COMPLETED,
        )

    @patch("catalog.services.wave.create_payout")
    def test_receive_amount_is_reduced_by_the_payout_fee_rate(self, mock_payout):
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded"}
        payment = self._payment(amount=12500)
        sweep_subscription_revenue(payment)
        self.assertEqual(mock_payout.call_args.kwargs["receive_amount"], 12375)

    @patch("catalog.services.wave.create_payout")
    def test_sweep_marks_payout_completed_on_success(self, mock_payout):
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded"}
        payment = self._payment(amount=12500)
        sweep_subscription_revenue(payment)
        payment.refresh_from_db()
        self.assertEqual(payment.payout_status, SubscriptionPaymentStatus.COMPLETED)

    @patch("catalog.services.wave.create_payout")
    def test_zero_fee_rate_sends_full_amount(self, mock_payout):
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded"}
        payment = self._payment(amount=12500)
        with override_settings(WAVE_PAYOUT_FEE_RATE=Decimal("0")):
            sweep_subscription_revenue(payment)
        self.assertEqual(mock_payout.call_args.kwargs["receive_amount"], 12500)

    @patch("catalog.services.wave.create_payout")
    def test_does_not_sweep_an_incomplete_payment(self, mock_payout):
        payment = SubscriptionPayment.objects.create(
            vendor=self.vendor, plan="LINGUERE", billing_period="MONTH", amount=12500,
            status=SubscriptionPaymentStatus.PENDING,
        )
        sweep_subscription_revenue(payment)
        mock_payout.assert_not_called()

    @patch("catalog.services.wave.create_payout")
    def test_does_not_sweep_twice(self, mock_payout):
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded"}
        payment = self._payment(amount=12500)
        sweep_subscription_revenue(payment)
        mock_payout.assert_called_once()
        sweep_subscription_revenue(payment)
        mock_payout.assert_called_once()  # still just once

    @patch("catalog.services.wave.create_payout")
    def test_small_amount_rounds_correctly(self, mock_payout):
        """9 900 (Diankh Bi inscription) x 1% = 99 -> 9 801."""
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded"}
        payment = self._payment(amount=9900)
        sweep_subscription_revenue(payment)
        self.assertEqual(mock_payout.call_args.kwargs["receive_amount"], 9801)

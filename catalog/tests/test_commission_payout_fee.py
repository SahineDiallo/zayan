"""commission._sweep moves a completed Diankh Bi commission payment out of
the shared Wave wallet to Zayan's own number — same real-payout fee
mechanics as vendors.services.subscription.sweep_subscription_revenue:
receive_amount is reduced by WAVE_PAYOUT_FEE_RATE so Wave's own transfer
fee doesn't silently drain the wallet beyond the commission amount."""
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase, override_settings

from catalog.models import CommissionPayment, CommissionPaymentStatus
from catalog.services.commission import _sweep
from .factories import make_vendor


@override_settings(WAVE_PAYOUT_FEE_RATE=Decimal("0.01"), ZAYAN_SUBSCRIPTION_PAYOUT_MSISDN="761786151")
class CommissionSweepFeeTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()

    def _payment(self, amount=2500):
        return CommissionPayment.objects.create(vendor=self.vendor, amount=amount)

    @patch("catalog.services.wave.create_payout")
    def test_receive_amount_is_reduced_by_the_payout_fee_rate(self, mock_payout):
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded"}
        payment = self._payment(amount=2500)
        _sweep(payment)
        self.assertEqual(mock_payout.call_args.kwargs["receive_amount"], 2475)

    @patch("catalog.services.wave.create_payout")
    def test_sweep_marks_payout_completed_on_success(self, mock_payout):
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded"}
        payment = self._payment(amount=2500)
        _sweep(payment)
        payment.refresh_from_db()
        self.assertEqual(payment.payout_status, CommissionPaymentStatus.COMPLETED)

    @patch("catalog.services.wave.create_payout")
    def test_does_not_sweep_twice(self, mock_payout):
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded"}
        payment = self._payment(amount=2500)
        _sweep(payment)
        mock_payout.assert_called_once()
        _sweep(payment)
        mock_payout.assert_called_once()

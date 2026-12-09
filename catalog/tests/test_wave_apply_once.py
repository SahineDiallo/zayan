"""Confirmation d'un paiement Wave : traitée une seule fois même si le
webhook et la vérification au retour arrivent ensemble, et refusée si le
montant encaissé ne couvre pas la commande."""
from unittest.mock import patch

from django.test import TestCase

from catalog import wave_views
from catalog.models import OrderStatus, PaymentStatus
from catalog.services import wave
from catalog.tests.factories import make_order, make_product, make_vendor


class ApplyCheckoutResultTests(TestCase):
    def setUp(self):
        product = make_product(make_vendor(), price="100", stock=5)
        self.order = make_order(vendors_products=[(product, 1)], payment_status=PaymentStatus.PENDING,
                                status=OrderStatus.PENDING)
        _fee, self.expected = wave.checkout_amounts(self.order.subtotal)

    def _apply(self, amount=None):
        session = {"payment_status": "succeeded", "transaction_id": "T1"}
        if amount is not None:
            session["amount"] = str(amount)
        return wave_views._apply_checkout_result(self.order, session, source="test")

    @patch.object(wave_views, "_fire_async")
    @patch.object(wave_views.inventory, "deduct_for_order")
    def test_second_confirmation_is_a_no_op(self, deduct, fire):
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self._apply(self.expected), "paid")
        with self.captureOnCommitCallbacks(execute=True):
            self.assertIsNone(self._apply(self.expected))
        self.assertEqual(deduct.call_count, 1)
        self.assertEqual(fire.call_count, 3)  # notifications, livraison, reversement — une seule fois
        self.order.refresh_from_db()
        self.assertEqual(self.order.payment_status, PaymentStatus.PAID)
        self.assertEqual(self.order.status, OrderStatus.CONFIRMED)

    @patch.object(wave_views, "_fire_async")
    @patch.object(wave_views.inventory, "deduct_for_order")
    def test_amount_below_expected_is_not_validated(self, deduct, fire):
        with self.captureOnCommitCallbacks(execute=True):
            self.assertIsNone(self._apply(1))
        self.order.refresh_from_db()
        self.assertEqual(self.order.payment_status, PaymentStatus.PENDING)
        self.assertEqual(self.order.payment_error_code, "amount_mismatch")
        deduct.assert_not_called()
        fire.assert_not_called()

    def test_checkout_amounts_adds_the_fee(self):
        self.assertEqual(wave.checkout_amounts(100), (1, 101))
        self.assertEqual(wave.checkout_amounts(15000), (150, 15150))

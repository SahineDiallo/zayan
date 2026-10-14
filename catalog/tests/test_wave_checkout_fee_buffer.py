"""The customer's Wave checkout amount includes a buffer
(settings.WAVE_PAYOUT_FEE_RATE, default 1%) on top of the product subtotal —
Wave deducts its own transfer fee when Zayan pays the vendor out, and this
buffer ensures the vendor still receives the full subtotal rather than that
fee silently eating into either the vendor's payout or Zayan's own wallet."""
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase, override_settings

from .factories import make_order, make_product, make_vendor


@override_settings(WAVE_PAYOUT_FEE_RATE=Decimal("0.01"))
class WaveCheckoutFeeBufferTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor(wave_number="770005544")
        self.product = make_product(self.vendor, price="10000")

    @patch("catalog.services.wave.create_checkout_session")
    def test_checkout_amount_includes_one_percent_buffer(self, mock_create):
        mock_create.return_value = {"id": "cos-1", "wave_launch_url": "https://wave.example/x"}
        order = make_order(vendors_products=[(self.product, 1)], payment_status="PENDING")
        r = self.client.post(
            "/api/checkout/wave/", data={"order_number": order.order_number}, content_type="application/json",
        )
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(mock_create.call_args.kwargs["amount"], 10100)

    @patch("catalog.services.wave.create_checkout_session")
    def test_buffer_rounds_to_nearest_franc(self, mock_create):
        mock_create.return_value = {"id": "cos-2", "wave_launch_url": "https://wave.example/y"}
        product = make_product(self.vendor, price="999")
        order = make_order(vendors_products=[(product, 1)], payment_status="PENDING")
        r = self.client.post(
            "/api/checkout/wave/", data={"order_number": order.order_number}, content_type="application/json",
        )
        self.assertEqual(r.status_code, 200, r.content)
        # 999 * 1.01 = 1008.99 -> rounds to 1009
        self.assertEqual(mock_create.call_args.kwargs["amount"], 1009)

    @patch("catalog.services.wave.create_checkout_session")
    @override_settings(WAVE_PAYOUT_FEE_RATE=Decimal("0"))
    def test_zero_fee_rate_charges_exact_subtotal(self, mock_create):
        mock_create.return_value = {"id": "cos-3", "wave_launch_url": "https://wave.example/z"}
        order = make_order(vendors_products=[(self.product, 1)], payment_status="PENDING")
        r = self.client.post(
            "/api/checkout/wave/", data={"order_number": order.order_number}, content_type="application/json",
        )
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(mock_create.call_args.kwargs["amount"], 10000)

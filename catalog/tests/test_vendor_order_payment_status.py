"""VendorOrderSerializer now exposes payment_status/payment_method
alongside the delivery status — a shop owner needs both, as two
independent tracks (see catalog.models.Order.sync_status_from_items for
the one place they're deliberately linked: cash-on-delivery)."""
from rest_framework.test import APITestCase

from catalog.models import PaymentMethod, PaymentStatus
from catalog.tests.factories import make_order, make_product, make_vendor, make_vendor_owner


class VendorOrderPaymentStatusTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.product = make_product(self.vendor, price="4000")
        self.client.force_authenticate(self.owner)

    def test_orders_mine_includes_payment_status_and_method(self):
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PAID,
        )
        r = self.client.get("/api/orders/mine/")
        self.assertEqual(r.status_code, 200, r.content)
        order_data = r.data["results"][0] if "results" in r.data else r.data[0]
        self.assertEqual(order_data["payment_status"], PaymentStatus.PAID)
        self.assertEqual(order_data["payment_method"], PaymentMethod.WAVE)
        self.assertIn("payment_status_display", order_data)
        self.assertIn("payment_method_display", order_data)

    def test_cod_unpaid_order_shows_pending_payment_status(self):
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PENDING,
        )
        r = self.client.get("/api/orders/mine/")
        self.assertEqual(r.status_code, 200, r.content)
        order_data = r.data["results"][0] if "results" in r.data else r.data[0]
        self.assertEqual(order_data["payment_status"], PaymentStatus.PENDING)

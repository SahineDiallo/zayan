"""An unpaid or failed Wave order is not a sale — it must never inflate a
vendor's chiffre d'affaires (revenue) on the dashboard/stats/sales_summary
endpoints, mirroring the same rule OrderViewSet.mine() already enforces for
which orders a vendor even sees."""
from rest_framework.test import APITestCase

from catalog.models import OrderStatus, PaymentMethod, PaymentStatus
from .factories import make_order, make_product, make_vendor, make_vendor_owner


class RevenueExcludesUnpaidWaveTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.product = make_product(self.vendor, price="5000")

    def _revenue(self, path):
        r = self.client.get(path, {'range': 'all'})
        self.assertEqual(r.status_code, 200, r.content)
        return r.data

    def test_pending_wave_order_excluded_from_stats(self):
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PENDING,
            status=OrderStatus.PENDING,
        )
        data = self._revenue('/api/orders/stats/')
        self.assertEqual(data['total_orders'], 0)
        self.assertEqual(float(data['total_revenue']), 0)

    def test_failed_wave_order_excluded_from_stats(self):
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.FAILED,
            status=OrderStatus.PENDING,
        )
        data = self._revenue('/api/orders/stats/')
        self.assertEqual(data['total_orders'], 0)
        self.assertEqual(float(data['total_revenue']), 0)

    def test_paid_wave_order_counted_in_stats(self):
        make_order(
            vendors_products=[(self.product, 2)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PAID,
            status=OrderStatus.CONFIRMED,
        )
        data = self._revenue('/api/orders/stats/')
        self.assertEqual(data['total_orders'], 1)
        self.assertEqual(float(data['total_revenue']), 10000)

    def test_unpaid_cash_order_still_counted(self):
        """Cash's revenue-recognition point is unchanged by this fix — it
        counts once placed, same as before."""
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PENDING,
            status=OrderStatus.PENDING,
        )
        data = self._revenue('/api/orders/stats/')
        self.assertEqual(data['total_orders'], 1)
        self.assertEqual(float(data['total_revenue']), 5000)

    def test_pending_wave_order_excluded_from_sales_summary(self):
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PENDING,
            status=OrderStatus.PENDING,
        )
        data = self._revenue('/api/orders/sales_summary/')
        self.assertEqual(float(data['total']['revenue']), 0)
        self.assertEqual(data['total']['count'], 0)

    def test_paid_wave_order_counted_in_sales_summary(self):
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PAID,
            status=OrderStatus.CONFIRMED,
        )
        data = self._revenue('/api/orders/sales_summary/')
        self.assertEqual(float(data['total']['revenue']), 5000)
        self.assertEqual(data['total']['count'], 1)

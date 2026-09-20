"""OrderViewSet.clients — one row per customer (by phone), scoped to a
vendor's own committed sales, sorted by total spent. Lets a vendor find who
their most active buyers are (e.g. to send them a gift)."""
from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.models import Order, OrderStatus, PaymentMethod, PaymentStatus
from .factories import make_order, make_product, make_vendor, make_vendor_owner


class ClientsAggregationTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.product = make_product(self.vendor, price="5000")

    def _clients(self):
        r = self.client.get('/api/orders/clients/')
        self.assertEqual(r.status_code, 200, r.content)
        return r.data['results'] if isinstance(r.data, dict) and 'results' in r.data else r.data

    def test_groups_multiple_orders_from_same_phone(self):
        for _ in range(2):
            order = make_order(
                vendors_products=[(self.product, 1)],
                payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PENDING,
            )
            Order.objects.filter(pk=order.pk).update(customer_phone="781112233", customer_name="Awa Ba")

        results = self._clients()
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['customer_phone'], "781112233")
        self.assertEqual(results[0]['order_count'], 2)
        self.assertEqual(float(results[0]['total_spent']), 10000.0)

    def test_sorted_by_total_spent_descending(self):
        big_spender = make_order(vendors_products=[(self.product, 5)], payment_method=PaymentMethod.CASH)
        Order.objects.filter(pk=big_spender.pk).update(customer_phone="781000001", customer_name="Gros client")
        small_spender = make_order(vendors_products=[(self.product, 1)], payment_method=PaymentMethod.CASH)
        Order.objects.filter(pk=small_spender.pk).update(customer_phone="781000002", customer_name="Petit client")

        results = self._clients()
        self.assertEqual(results[0]['customer_phone'], "781000001")
        self.assertEqual(results[1]['customer_phone'], "781000002")

    def test_pending_wave_order_excluded(self):
        order = make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PENDING,
            status=OrderStatus.PENDING,
        )
        Order.objects.filter(pk=order.pk).update(customer_phone="781000003")
        self.assertEqual(self._clients(), [])

    def test_uses_most_recent_name_for_phone(self):
        first = make_order(vendors_products=[(self.product, 1)], payment_method=PaymentMethod.CASH)
        Order.objects.filter(pk=first.pk).update(
            customer_phone="781000004", customer_name="Ancien nom",
            created_at=timezone.now() - timezone.timedelta(days=5),
        )
        second = make_order(vendors_products=[(self.product, 1)], payment_method=PaymentMethod.CASH)
        Order.objects.filter(pk=second.pk).update(customer_phone="781000004", customer_name="Nouveau nom")

        results = self._clients()
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['customer_name'], "Nouveau nom")

    def test_other_vendors_orders_not_counted(self):
        other_vendor = make_vendor()
        other_product = make_product(other_vendor, price="3000")
        order = make_order(vendors_products=[(other_product, 1)], payment_method=PaymentMethod.CASH)
        Order.objects.filter(pk=order.pk).update(customer_phone="781000005")
        self.assertEqual(self._clients(), [])

    def test_empty_customer_phone_excluded(self):
        order = make_order(vendors_products=[(self.product, 1)], payment_method=PaymentMethod.CASH)
        Order.objects.filter(pk=order.pk).update(customer_phone="")
        self.assertEqual(self._clients(), [])

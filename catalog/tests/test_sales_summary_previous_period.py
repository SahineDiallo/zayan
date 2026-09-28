"""sales_summary's 'previous period' comparison — added to power the Ventes
page's trend-delta badges (e.g. '+14.2% vs période précédente'). A delta only
makes sense when the vendor picked an explicit, equal-length date range; with
no range, 'previous' must stay null rather than fabricate a comparison."""
from datetime import date, timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.models import Order, OrderStatus, PaymentMethod, PaymentStatus
from catalog.tests.factories import make_order, make_product, make_vendor, make_vendor_owner


def _set_order_date(order, day):
    """Backdate an order's created_at, bypassing auto_now_add via .update()."""
    dt = timezone.make_aware(timezone.datetime(day.year, day.month, day.day, 12, 0, 0))
    Order.objects.filter(pk=order.pk).update(created_at=dt)


class SalesSummaryPreviousPeriodTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.product = make_product(self.vendor, price="1000")

    def _summary(self, **params):
        r = self.client.get('/api/orders/sales_summary/', params)
        self.assertEqual(r.status_code, 200, r.content)
        return r.data

    def test_previous_is_null_without_date_range(self):
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PAID,
            status=OrderStatus.CONFIRMED,
        )
        data = self._summary()
        self.assertIsNone(data['previous'])

    def test_previous_is_null_with_only_start_date(self):
        data = self._summary(start_date='2026-09-01')
        self.assertIsNone(data['previous'])

    def test_previous_period_is_equal_length_and_immediately_before(self):
        """A 5-day current window (Sep 10-14) must compare against the 5-day
        window immediately before it (Sep 5-9), not any other range."""
        today = date(2026, 9, 14)
        in_current = make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PAID,
            status=OrderStatus.CONFIRMED,
        )
        _set_order_date(in_current, date(2026, 9, 12))

        in_previous = make_order(
            vendors_products=[(self.product, 3)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PAID,
            status=OrderStatus.CONFIRMED,
        )
        _set_order_date(in_previous, date(2026, 9, 7))

        # Just outside the previous window (one day too early) — must be excluded.
        too_early = make_order(
            vendors_products=[(self.product, 5)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PAID,
            status=OrderStatus.CONFIRMED,
        )
        _set_order_date(too_early, date(2026, 9, 4))

        data = self._summary(start_date='2026-09-10', end_date=today.isoformat())
        self.assertEqual(data['total']['count'], 1)
        self.assertEqual(float(data['total']['revenue']), 1000)
        self.assertIsNotNone(data['previous'])
        self.assertEqual(data['previous']['total']['count'], 1)
        self.assertEqual(float(data['previous']['total']['revenue']), 3000)

    def test_previous_period_respects_channel_filter(self):
        current = make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PAID,
            status=OrderStatus.CONFIRMED,
        )
        _set_order_date(current, date(2026, 9, 12))
        current.channel = 'POS'
        current.save(update_fields=['channel'])

        previous_pos = make_order(
            vendors_products=[(self.product, 2)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PAID,
            status=OrderStatus.CONFIRMED,
        )
        _set_order_date(previous_pos, date(2026, 9, 7))
        previous_pos.channel = 'POS'
        previous_pos.save(update_fields=['channel'])

        previous_online = make_order(
            vendors_products=[(self.product, 9)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PAID,
            status=OrderStatus.CONFIRMED,
        )
        _set_order_date(previous_online, date(2026, 9, 7))
        previous_online.channel = 'ONLINE'
        previous_online.save(update_fields=['channel'])

        data = self._summary(start_date='2026-09-10', end_date='2026-09-14', channel='POS')
        self.assertEqual(data['total']['count'], 1)
        self.assertIsNotNone(data['previous'])
        # Only the POS previous order (qty 2) should count, not the online one (qty 9).
        self.assertEqual(float(data['previous']['total']['revenue']), 2000)

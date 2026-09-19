"""send_weekly_digest totals each vendor's last 7 days of *committed* sales
— same rule as sales_summary()/mine(): paid Wave, any CASH order, or a POS
sale. An abandoned Wave checkout must not inflate the digest, and orders
older than 7 days must not count towards "this week"."""
from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from catalog.models import Order, OrderStatus, PaymentMethod, PaymentStatus
from .factories import make_order, make_product, make_vendor


class WeeklyDigestTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.vendor.whatsapp_number = "770000001"
        self.vendor.save()
        self.product = make_product(self.vendor, price="5000")

    def _run(self, dry=False):
        out = StringIO()
        call_command("send_weekly_digest", dry_run=dry, stdout=out)
        return out.getvalue()

    @patch("catalog.services.whatsapp.whatsapp_service.notify_weekly_summary")
    def test_paid_order_this_week_counted(self, mock_notify):
        make_order(
            vendors_products=[(self.product, 2)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PAID,
        )
        self._run()
        mock_notify.assert_called_once()
        called_vendor, stats = mock_notify.call_args[0]
        self.assertEqual(called_vendor, self.vendor)
        self.assertEqual(stats["order_count"], 1)
        self.assertEqual(float(stats["revenue"]), 10000.0)
        self.assertEqual(stats["top_product"], self.product.name)

    @patch("catalog.services.whatsapp.whatsapp_service.notify_weekly_summary")
    def test_pending_wave_order_excluded(self, mock_notify):
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PENDING,
            status=OrderStatus.PENDING,
        )
        self._run()
        mock_notify.assert_not_called()

    @patch("catalog.services.whatsapp.whatsapp_service.notify_weekly_summary")
    def test_cash_order_counted_even_if_payment_status_pending(self, mock_notify):
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PENDING,
        )
        self._run()
        mock_notify.assert_called_once()

    @patch("catalog.services.whatsapp.whatsapp_service.notify_weekly_summary")
    def test_order_older_than_7_days_excluded(self, mock_notify):
        order = make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PAID,
        )
        Order.objects.filter(pk=order.pk).update(created_at=timezone.now() - timezone.timedelta(days=10))
        self._run()
        mock_notify.assert_not_called()

    @patch("catalog.services.whatsapp.whatsapp_service.notify_weekly_summary")
    def test_no_sales_skips_vendor(self, mock_notify):
        self._run()
        mock_notify.assert_not_called()

    @patch("catalog.services.whatsapp.whatsapp_service.notify_weekly_summary")
    def test_no_phone_skips_vendor(self, mock_notify):
        self.vendor.whatsapp_number = ""
        self.vendor.phone = ""
        self.vendor.save()
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PENDING,
        )
        self._run()
        mock_notify.assert_not_called()

    @patch("catalog.services.whatsapp.whatsapp_service.notify_weekly_summary")
    def test_dry_run_does_not_send(self, mock_notify):
        make_order(
            vendors_products=[(self.product, 1)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PENDING,
        )
        self._run(dry=True)
        mock_notify.assert_not_called()

"""check_low_stock runs as a fresh process every time cron fires it, so its
dedup has to survive that (Vendor.last_low_stock_alert_at), not rely on an
in-memory cache that starts empty on every invocation."""
from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from .factories import make_product, make_vendor


class LowStockAlertTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.vendor.whatsapp_number = "770000001"
        self.vendor.save()

    def _run(self, dry=False):
        out = StringIO()
        call_command("check_low_stock", dry_run=dry, stdout=out)
        return out.getvalue()

    @patch("catalog.services.whatsapp.whatsapp_service.notify_low_stock")
    def test_low_stock_variant_triggers_alert(self, mock_notify):
        product = make_product(self.vendor, stock=3)
        self._run()
        mock_notify.assert_called_once()
        called_vendor, called_variants = mock_notify.call_args[0]
        self.assertEqual(called_vendor, self.vendor)
        self.assertEqual([v.id for v in called_variants], [product.variants.first().id])

    @patch("catalog.services.whatsapp.whatsapp_service.notify_low_stock")
    def test_healthy_stock_not_alerted(self, mock_notify):
        make_product(self.vendor, stock=50)
        self._run()
        mock_notify.assert_not_called()

    @patch("catalog.services.whatsapp.whatsapp_service.notify_low_stock")
    def test_zero_stock_not_alerted(self, mock_notify):
        """Out of stock is a different problem (inventory report already
        surfaces it) — this alert is specifically "about to run out"."""
        make_product(self.vendor, stock=0)
        self._run()
        mock_notify.assert_not_called()

    @patch("catalog.services.whatsapp.whatsapp_service.notify_low_stock")
    def test_no_whatsapp_number_skips_alert(self, mock_notify):
        self.vendor.whatsapp_number = ""
        self.vendor.save()
        make_product(self.vendor, stock=2)
        self._run()
        mock_notify.assert_not_called()

    @patch("catalog.services.whatsapp.whatsapp_service.notify_low_stock")
    def test_dedup_skips_within_window(self, mock_notify):
        make_product(self.vendor, stock=2)
        self._run()
        mock_notify.assert_called_once()

        self.vendor.refresh_from_db()
        self.assertIsNotNone(self.vendor.last_low_stock_alert_at)

        self._run()  # second call, still within the dedup window
        mock_notify.assert_called_once()  # not called again

    @patch("catalog.services.whatsapp.whatsapp_service.notify_low_stock")
    def test_dedup_window_expired_alerts_again(self, mock_notify):
        make_product(self.vendor, stock=2)
        self.vendor.last_low_stock_alert_at = timezone.now() - timezone.timedelta(days=10)
        self.vendor.save()
        self._run()
        mock_notify.assert_called_once()

    @patch("catalog.services.whatsapp.whatsapp_service.notify_low_stock")
    def test_dry_run_does_not_persist_or_send(self, mock_notify):
        make_product(self.vendor, stock=2)
        self._run(dry=True)
        mock_notify.assert_not_called()
        self.vendor.refresh_from_db()
        self.assertIsNone(self.vendor.last_low_stock_alert_at)

    @patch("catalog.services.whatsapp.whatsapp_service.notify_low_stock")
    def test_inactive_vendor_excluded(self, mock_notify):
        self.vendor.is_active = False
        self.vendor.save()
        make_product(self.vendor, stock=2)
        self._run()
        mock_notify.assert_not_called()

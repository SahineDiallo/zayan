"""Tâche reconcile_wave_orders : rattrapage des paiements Wave dont le webhook
s'est perdu, et annulation des commandes Wave jamais payées."""
from datetime import timedelta
from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from catalog import wave_views
from catalog.models import Order, OrderStatus, PaymentStatus
from catalog.tests.factories import make_order, make_product, make_vendor

PAID = {"payment_status": "succeeded", "checkout_status": "complete", "amount": "101", "transaction_id": "T1"}
OPEN = {"payment_status": "processing", "checkout_status": "open"}
EXPIRED = {"payment_status": "cancelled", "checkout_status": "expired"}


class ReconcileWaveOrdersTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor(name="Zayden")
        self.product = make_product(self.vendor, price="100", stock=5)

    def _pending(self, age):
        o = make_order(vendors_products=[(self.product, 1)], payment_status=PaymentStatus.PENDING,
                       status=OrderStatus.PENDING)
        Order.objects.filter(pk=o.pk).update(created_at=timezone.now() - age)
        o.refresh_from_db()
        return o

    def _run(self, session, **kw):
        out = StringIO()
        with patch("catalog.services.wave.get_checkout_session", return_value=session), \
             patch("catalog.services.wave.expire_checkout") as expire, \
             patch.object(wave_views, "_notify_paid") as notify, \
             patch("catalog.services.settlement.settle_on_payment") as settle, \
             patch("catalog.services.delivery.ensure_delivery_by_number"), \
             patch("catalog.management.commands.reconcile_wave_orders._alert"), \
             self.captureOnCommitCallbacks(execute=True):
            call_command("reconcile_wave_orders", stdout=out, stderr=StringIO(), **kw)
        return out.getvalue(), expire, notify, settle

    def test_missed_payment_is_recovered_and_vendor_paid(self):
        o = self._pending(timedelta(minutes=30))
        out, _e, notify, settle = self._run(PAID)
        o.refresh_from_db()
        self.assertEqual(o.payment_status, PaymentStatus.PAID)
        self.assertEqual(o.status, OrderStatus.CONFIRMED)
        notify.assert_called_once_with(o.id)
        settle.assert_called_once_with(o.id)
        self.assertIn("1 paiement(s) rattrapé(s)", out)

    def test_recent_order_left_to_the_webhook(self):
        o = self._pending(timedelta(minutes=2))
        self._run(PAID)
        o.refresh_from_db()
        self.assertEqual(o.payment_status, PaymentStatus.PENDING)

    def test_unpaid_young_order_is_kept(self):
        o = self._pending(timedelta(hours=5))
        self._run(EXPIRED)
        o.refresh_from_db()
        self.assertEqual(o.status, OrderStatus.PENDING)

    def test_abandoned_order_is_cancelled_after_closing_session(self):
        o = self._pending(timedelta(hours=50))
        _out, expire, _n, _s = self._run(OPEN)
        expire.assert_called_once_with(o.wave_checkout_session_id)
        o.refresh_from_db()
        self.assertEqual(o.status, OrderStatus.CANCELLED)
        self.assertEqual(o.payment_error_code, "abandoned")
        self.assertFalse(o.items.exclude(status=OrderStatus.CANCELLED).exists())

    def test_cannot_close_session_means_no_cancel(self):
        from catalog.services import wave
        o = self._pending(timedelta(hours=50))
        with patch("catalog.services.wave.get_checkout_session", return_value=OPEN), \
             patch("catalog.services.wave.expire_checkout", side_effect=wave.WaveError("down", "Wave indisponible")):
            call_command("reconcile_wave_orders", stdout=StringIO(), stderr=StringIO())
        o.refresh_from_db()
        self.assertEqual(o.status, OrderStatus.PENDING)

    def test_dry_run_changes_nothing(self):
        o = self._pending(timedelta(hours=50))
        self._run(EXPIRED, dry_run=True)
        o.refresh_from_db()
        self.assertEqual(o.status, OrderStatus.PENDING)

    def test_late_payment_revives_abandoned_order(self):
        o = self._pending(timedelta(hours=50))
        self._run(EXPIRED)
        o.refresh_from_db()
        self.assertEqual(o.status, OrderStatus.CANCELLED)
        with patch.object(wave_views, "_fire_async"), patch("catalog.services.inventory.deduct_for_order"):
            wave_views._apply_checkout_result(o, PAID, source="webhook")
        o.refresh_from_db()
        self.assertEqual(o.status, OrderStatus.CONFIRMED)
        self.assertEqual(o.payment_status, PaymentStatus.PAID)
        self.assertFalse(o.items.filter(status=OrderStatus.CANCELLED).exists())

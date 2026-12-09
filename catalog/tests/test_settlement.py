from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase

from catalog.models import (
    OrderStatus, PaymentMethod, PaymentStatus, SettlementStatus, VendorSettlement,
)
from catalog.services import settlement
from .factories import make_order, make_product, make_vendor


class BuildSettlementsTests(TestCase):
    def setUp(self):
        self.v1 = make_vendor("Shop One")
        self.v2 = make_vendor("Shop Two")
        self.p1 = make_product(self.v1, price="1000")
        self.p2 = make_product(self.v2, price="2500")

    def test_requires_paid(self):
        order = make_order(vendors_products=[(self.p1, 1)], payment_status=PaymentStatus.PENDING)
        with self.assertRaises(settlement.SettlementError):
            settlement.build_settlements(order, require_delivered=False)

    def test_requires_delivered_by_default(self):
        order = make_order(vendors_products=[(self.p1, 1)], status=OrderStatus.CONFIRMED)
        with self.assertRaises(settlement.SettlementError):
            settlement.build_settlements(order, require_delivered=True)

    def test_single_vendor_amount(self):
        order = make_order(vendors_products=[(self.p1, 3)], status=OrderStatus.DELIVERED)
        rows = settlement.build_settlements(order, require_delivered=True)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0].gross_amount, Decimal("3000"))
        self.assertEqual(rows[0].net_amount, Decimal("3000"))  # commission 0
        self.assertEqual(rows[0].fee_amount, Decimal("0"))

    def test_multi_vendor_split(self):
        order = make_order(
            vendors_products=[(self.p1, 2), (self.p2, 1)], status=OrderStatus.DELIVERED
        )
        rows = {r.vendor_id: r for r in settlement.build_settlements(order, require_delivered=True)}
        self.assertEqual(rows[self.v1.id].net_amount, Decimal("2000"))
        self.assertEqual(rows[self.v2.id].net_amount, Decimal("2500"))

    def test_idempotent(self):
        order = make_order(vendors_products=[(self.p1, 1)], status=OrderStatus.DELIVERED)
        settlement.build_settlements(order, require_delivered=True)
        settlement.build_settlements(order, require_delivered=True)
        self.assertEqual(VendorSettlement.objects.filter(order=order).count(), 1)


class SettleOnDeliveryTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor(wave_number="771112233")
        self.product = make_product(self.vendor, price="5000")

    @patch("catalog.services.wave.create_payout")
    def test_paid_wave_order_pays_out(self, mock_payout):
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded", "fee": "50"}
        order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.DELIVERED)
        rows = settlement.settle_on_delivery(order)
        self.assertEqual(rows[0].status, SettlementStatus.PAID)
        mock_payout.assert_called_once()

    @patch("catalog.services.wave.create_payout")
    def test_cash_order_no_auto_payout(self, mock_payout):
        order = make_order(
            vendors_products=[(self.product, 1)],
            payment_status=PaymentStatus.PENDING, payment_method=PaymentMethod.CASH,
            status=OrderStatus.DELIVERED,
        )
        rows = settlement.settle_on_delivery(order)
        self.assertEqual(rows, [])
        mock_payout.assert_not_called()

    @patch("catalog.services.wave.create_payout")
    def test_auto_settle_order_needs_delivered(self, mock_payout):
        mock_payout.return_value = {"id": "pt-2", "status": "succeeded"}
        order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.CONFIRMED)
        self.assertIsNone(settlement.auto_settle_order(order.order_number))
        mock_payout.assert_not_called()

        order.status = OrderStatus.DELIVERED
        order.save(update_fields=["status"])
        settlement.auto_settle_order(order.order_number)
        mock_payout.assert_called_once()


class SettleOnPaymentTests(TestCase):
    """Payout fires the moment payment clears — not gated on delivery, since
    an online order can't be paid-and-delivered in the same instant the way
    a POS sale is (see catalog.wave_views._apply_checkout_result)."""

    def setUp(self):
        self.vendor = make_vendor(wave_number="771112233")
        self.product = make_product(self.vendor, price="5000")

    @patch("catalog.services.wave.create_payout")
    def test_paid_wave_order_pays_out_without_being_delivered(self, mock_payout):
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded", "fee": "50"}
        order = make_order(
            vendors_products=[(self.product, 1)],
            payment_status=PaymentStatus.PAID, payment_method=PaymentMethod.WAVE,
            status=OrderStatus.CONFIRMED,  # NOT delivered
        )
        rows = settlement.settle_on_payment(order.id)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0].status, SettlementStatus.PAID)
        mock_payout.assert_called_once()

    @patch("catalog.services.wave.create_payout")
    def test_unpaid_order_is_not_settled(self, mock_payout):
        order = make_order(
            vendors_products=[(self.product, 1)],
            payment_status=PaymentStatus.PENDING, payment_method=PaymentMethod.WAVE,
            status=OrderStatus.PENDING,
        )
        rows = settlement.settle_on_payment(order.id)
        self.assertEqual(rows, [])
        mock_payout.assert_not_called()

    @patch("catalog.services.wave.create_payout")
    def test_cash_order_is_not_settled(self, mock_payout):
        order = make_order(
            vendors_products=[(self.product, 1)],
            payment_status=PaymentStatus.PAID, payment_method=PaymentMethod.CASH,
            status=OrderStatus.CONFIRMED,
        )
        rows = settlement.settle_on_payment(order.id)
        self.assertEqual(rows, [])
        mock_payout.assert_not_called()

    @patch("catalog.services.wave.create_payout")
    def test_already_paid_settlement_is_not_paid_out_twice(self, mock_payout):
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded", "fee": "50"}
        order = make_order(
            vendors_products=[(self.product, 1)],
            payment_status=PaymentStatus.PAID, payment_method=PaymentMethod.WAVE,
            status=OrderStatus.CONFIRMED,
        )
        settlement.settle_on_payment(order.id)
        mock_payout.assert_called_once()
        settlement.settle_on_payment(order.id)
        mock_payout.assert_called_once()  # still just once — no duplicate payout

    @patch("catalog.services.wave.create_payout")
    def test_unknown_order_id_returns_empty(self, mock_payout):
        import uuid
        rows = settlement.settle_on_payment(uuid.uuid4())
        self.assertEqual(rows, [])
        mock_payout.assert_not_called()


class MultiVendorRetryTests(TestCase):
    """Commande multi-boutiques : si le versement d'une boutique échoue alors
    que l'autre est payée, il doit être relancé (avant, il ne l'était jamais)."""

    def setUp(self):
        self.ok = make_vendor("Shop Ok", wave_number="771112233")
        self.ko = make_vendor("Shop Ko", wave_number="772223344")
        self.p_ok = make_product(self.ok, price="1000")
        self.p_ko = make_product(self.ko, price="2000")
        self.order = make_order(
            vendors_products=[(self.p_ok, 1), (self.p_ko, 1)],
            payment_status=PaymentStatus.PAID, payment_method=PaymentMethod.WAVE,
            status=OrderStatus.CONFIRMED,
        )

    def _first_run_one_fails(self):
        from catalog.services import wave

        def payout(**kw):
            if kw["mobile"].endswith("772223344"):
                raise wave.WaveError("internal-server-error", "Wave indisponible", http_status=503)
            return {"id": "pt-ok", "status": "succeeded", "fee": "10"}

        with patch("catalog.services.wave.create_payout", side_effect=payout):
            settlement.settle_on_payment(self.order.id)
        statuses = dict(VendorSettlement.objects.filter(order=self.order).values_list("vendor__slug", "status"))
        self.assertEqual(statuses[self.ok.slug], SettlementStatus.PAID)
        self.assertNotEqual(statuses[self.ko.slug], SettlementStatus.PAID)

    @patch("catalog.services.wave.create_payout")
    def test_failed_vendor_is_retried_and_paid_vendor_is_not(self, mock_payout):
        self._first_run_one_fails()
        mock_payout.return_value = {"id": "pt-ko", "status": "succeeded", "fee": "20"}
        settlement.settle_on_payment(self.order.id)
        mock_payout.assert_called_once()
        self.assertTrue(mock_payout.call_args.kwargs["mobile"].endswith("772223344"))
        self.assertFalse(VendorSettlement.objects.filter(order=self.order).exclude(status=SettlementStatus.PAID).exists())

    @patch("catalog.services.wave.create_payout")
    def test_cron_sweep_picks_up_partially_paid_order(self, mock_payout):
        from io import StringIO
        from django.core.management import call_command
        self._first_run_one_fails()
        mock_payout.return_value = {"id": "pt-ko", "status": "succeeded", "fee": "20"}
        call_command("auto_settle_orders", stdout=StringIO())
        mock_payout.assert_called_once()

    @patch("catalog.services.wave.create_payout")
    def test_reversed_settlement_is_never_paid_again(self, mock_payout):
        mock_payout.return_value = {"id": "pt", "status": "succeeded", "fee": "10"}
        settlement.settle_on_payment(self.order.id)
        VendorSettlement.objects.filter(order=self.order, vendor=self.ko).update(status=SettlementStatus.REVERSED)
        mock_payout.reset_mock()
        settlement.settle_on_payment(self.order.id)
        mock_payout.assert_not_called()

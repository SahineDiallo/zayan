from unittest.mock import patch

from django.test import TestCase

from catalog.models import (
    OrderStatus, PaymentMethod, PaymentStatus, SettlementStatus, VendorSettlement,
)
from catalog.services import inventory
from catalog.services import refund as refund_svc
from .factories import make_order, make_product, make_vendor


class CancelEligibilityTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.product = make_product(self.vendor, price="3000")

    def test_paid_unsettled_can_auto_refund(self):
        order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.CONFIRMED)
        can, auto, why = refund_svc.cancel_eligibility(order)
        self.assertTrue(can)
        self.assertTrue(auto)

    def test_shipped_cannot_cancel(self):
        order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.SHIPPED)
        can, *_ = refund_svc.cancel_eligibility(order)
        self.assertFalse(can)

    def test_settled_cannot_cancel(self):
        order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.CONFIRMED)
        VendorSettlement.objects.create(
            order=order, vendor=self.vendor, gross_amount=3000, net_amount=3000,
            status=SettlementStatus.PAID,
        )
        can, *_ = refund_svc.cancel_eligibility(order)
        self.assertFalse(can)


class CancelOrderTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.product = make_product(self.vendor, price="3000", stock=5)

    @patch("catalog.services.wave.refund_checkout")
    def test_cancel_paid_order_refunds_and_restocks(self, mock_refund):
        mock_refund.return_value = {"id": "rf-1"}
        order = make_order(vendors_products=[(self.product, 2)], status=OrderStatus.CONFIRMED)
        variant = self.product.variants.first()
        start_stock = variant.stock
        # Stock only ever leaves the shelf once Wave confirms payment (see
        # catalog.services.inventory) — the factory builds an already-PAID
        # order directly, bypassing that webhook, so simulate it here.
        inventory.deduct_for_order(order)
        variant.refresh_from_db()
        self.assertEqual(variant.stock, start_stock - 2)

        order, refund = refund_svc.cancel_order(
            order.order_number, reason="test", actor_role="BUYER"
        )
        self.assertEqual(order.status, OrderStatus.CANCELLED)
        self.assertIsNotNone(refund)
        mock_refund.assert_called_once_with("cos-test")
        order.refresh_from_db()
        self.assertEqual(order.payment_status, PaymentStatus.REFUNDED)
        variant.refresh_from_db()
        self.assertEqual(variant.stock, start_stock)

    @patch("catalog.services.wave.refund_checkout")
    def test_cancel_cash_order_no_wave_call(self, mock_refund):
        order = make_order(
            vendors_products=[(self.product, 1)],
            payment_status=PaymentStatus.PENDING, payment_method=PaymentMethod.CASH,
            status=OrderStatus.CONFIRMED,
        )
        order, refund = refund_svc.cancel_order(
            order.order_number, reason="x", actor_role="BUYER"
        )
        self.assertEqual(order.status, OrderStatus.CANCELLED)
        self.assertIsNone(refund)
        mock_refund.assert_not_called()

    def test_cancel_blocked_when_settled(self):
        order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.CONFIRMED)
        VendorSettlement.objects.create(
            order=order, vendor=self.vendor, gross_amount=3000, net_amount=3000,
            status=SettlementStatus.PAID,
        )
        with self.assertRaises(refund_svc.CancelBlocked):
            refund_svc.cancel_order(order.order_number, reason="x", actor_role="BUYER")

    @patch("catalog.services.wave.refund_checkout")
    def test_refund_order_blocked_when_settled_without_override(self, mock_refund):
        order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.DELIVERED)
        VendorSettlement.objects.create(
            order=order, vendor=self.vendor, gross_amount=3000, net_amount=3000,
            status=SettlementStatus.PAID,
        )
        with self.assertRaises(refund_svc.RefundError):
            refund_svc.refund_order(order.order_number, reason="x")
        mock_refund.assert_not_called()

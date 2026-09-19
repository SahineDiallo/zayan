"""Stock must never leave the shelf until an order is actually committed:
paid (WAVE) or being prepared (CASH). See catalog/services/inventory.py.
"""
from decimal import Decimal

from django.test import TestCase

from catalog.models import Delivery, DeliveryStatus, OrderItem, OrderStatus, PaymentMethod, PaymentStatus
from catalog.services import delivery as delivery_svc
from catalog.services import inventory
from catalog.wave_views import _apply_checkout_result
from .factories import make_driver, make_order, make_product, make_vendor


class DeductForOrderTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.product = make_product(self.vendor, price="1000", stock=10)

    def test_checkout_never_decrements(self):
        """Building the order graph itself (what OrderViewSet.create does,
        minus the HTTP layer) must not touch stock — only a later trigger does."""
        order = make_order(vendors_products=[(self.product, 3)], status=OrderStatus.PENDING)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 10)
        item = order.items.get()
        self.assertFalse(item.stock_deducted)

    def test_wave_paid_deducts(self):
        order = make_order(
            vendors_products=[(self.product, 3)], payment_method=PaymentMethod.WAVE,
            payment_status=PaymentStatus.PENDING, status=OrderStatus.PENDING,
        )
        inventory.deduct_for_order(order)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 7)
        self.assertTrue(order.items.get().stock_deducted)

    def test_deduct_is_idempotent(self):
        order = make_order(vendors_products=[(self.product, 3)])
        inventory.deduct_for_order(order)
        inventory.deduct_for_order(order)  # must not double-deduct
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 7)

    def test_insufficient_stock_raises_and_leaves_item_undeducted(self):
        order = make_order(vendors_products=[(self.product, 50)])
        with self.assertRaises(inventory.InsufficientStockError):
            inventory.deduct_for_order(order)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 10)
        self.assertFalse(order.items.get().stock_deducted)

    def test_cancelled_items_excluded(self):
        order = make_order(vendors_products=[(self.product, 3)])
        order.items.update(status=OrderStatus.CANCELLED)
        inventory.deduct_for_order(order)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 10)


class RestockTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.product = make_product(self.vendor, price="1000", stock=10)

    def test_restock_only_if_deducted(self):
        order = make_order(vendors_products=[(self.product, 3)])
        item = order.items.get()
        inventory.restock_item(item)  # never deducted — no-op
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 10)

    def test_restock_after_deduct(self):
        order = make_order(vendors_products=[(self.product, 3)])
        inventory.deduct_for_order(order)
        inventory.restock_order(order)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 10)
        self.assertFalse(order.items.get().stock_deducted)

    def test_restock_is_idempotent(self):
        order = make_order(vendors_products=[(self.product, 3)])
        inventory.deduct_for_order(order)
        inventory.restock_order(order)
        inventory.restock_order(order)  # must not double-restock
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 10)


class WaveWebhookDeductionTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor(wave_number="770001111")
        self.product = make_product(self.vendor, price="2000", stock=5)

    def test_apply_checkout_result_deducts_on_success(self):
        order = make_order(
            vendors_products=[(self.product, 2)], payment_method=PaymentMethod.WAVE,
            payment_status=PaymentStatus.PENDING, status=OrderStatus.PENDING,
        )
        with self.captureOnCommitCallbacks(execute=True):
            _apply_checkout_result(order, {"payment_status": "succeeded", "transaction_id": "T1"}, source="test")
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 3)
        order.refresh_from_db()
        self.assertEqual(order.payment_status, PaymentStatus.PAID)

    def test_apply_checkout_result_untouched_on_failure(self):
        order = make_order(
            vendors_products=[(self.product, 2)], payment_method=PaymentMethod.WAVE,
            payment_status=PaymentStatus.PENDING, status=OrderStatus.PENDING,
        )
        _apply_checkout_result(order, {"payment_status": "failed"}, source="test")
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 5)

    def test_apply_checkout_result_is_idempotent(self):
        order = make_order(
            vendors_products=[(self.product, 2)], payment_method=PaymentMethod.WAVE,
            payment_status=PaymentStatus.PENDING, status=OrderStatus.PENDING,
        )
        with self.captureOnCommitCallbacks(execute=True):
            _apply_checkout_result(order, {"payment_status": "succeeded", "transaction_id": "T1"}, source="test")
        order.refresh_from_db()
        with self.captureOnCommitCallbacks(execute=True):
            _apply_checkout_result(order, {"payment_status": "succeeded", "transaction_id": "T1"}, source="test-again")
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 3)  # not 1 — the second call is a no-op


class CashDeliveryDeductionTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor(wave_number="770002222")
        self.product = make_product(self.vendor, price="1500", stock=8)
        self.driver = make_driver(self.vendor)

    def _cash_order(self, qty=2):
        return make_order(
            vendors_products=[(self.product, qty)], payment_method=PaymentMethod.CASH,
            payment_status=PaymentStatus.PENDING, status=OrderStatus.CONFIRMED,
        )

    def test_assignment_does_not_deduct(self):
        order = self._cash_order()
        delivery_svc.ensure_deliveries(order)
        d = Delivery.objects.get(order=order, vendor=self.vendor)
        delivery_svc.assign_driver(d, self.driver)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 8)

    def test_preparing_deducts(self):
        order = self._cash_order()
        delivery_svc.ensure_deliveries(order)
        d = Delivery.objects.get(order=order, vendor=self.vendor)
        delivery_svc.set_status(d, DeliveryStatus.PREPARING)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 6)
        self.assertTrue(order.items.get().stock_deducted)

    def test_preparing_is_idempotent_across_status_moves(self):
        order = self._cash_order()
        delivery_svc.ensure_deliveries(order)
        d = Delivery.objects.get(order=order, vendor=self.vendor)
        delivery_svc.set_status(d, DeliveryStatus.PREPARING)
        delivery_svc.assign_driver(d, self.driver)
        d.refresh_from_db()
        delivery_svc.set_status(d, DeliveryStatus.PICKED_UP)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 6)  # still just the one deduction

    def test_skipping_preparing_still_deducts(self):
        """ASSIGNED -> PICKED_UP is a valid transition that skips PREPARING
        outright — deduction must still fire the first time delivery commits."""
        order = self._cash_order()
        delivery_svc.ensure_deliveries(order)
        d = Delivery.objects.get(order=order, vendor=self.vendor)
        delivery_svc.assign_driver(d, self.driver)
        d.refresh_from_db()
        delivery_svc.set_status(d, DeliveryStatus.PICKED_UP)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 6)

    def test_wave_order_delivery_never_deducts_here(self):
        """A WAVE order's Delivery reaching PREPARING must NOT double-deduct
        — that order's stock is (or will be) handled by the payment webhook."""
        order = make_order(
            vendors_products=[(self.product, 2)], payment_method=PaymentMethod.WAVE,
            payment_status=PaymentStatus.PAID, status=OrderStatus.CONFIRMED,
        )
        delivery_svc.ensure_deliveries(order)
        d = Delivery.objects.get(order=order, vendor=self.vendor)
        delivery_svc.set_status(d, DeliveryStatus.PREPARING)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 8)  # untouched by the delivery-side hook

    def test_multi_vendor_scoping(self):
        """Vendor A's delivery reaching PREPARING must not touch vendor B's stock."""
        vendor_b = make_vendor(wave_number="770003333")
        product_b = make_product(vendor_b, price="1200", stock=4)
        order = make_order(
            vendors_products=[(self.product, 1), (product_b, 1)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PENDING,
            status=OrderStatus.CONFIRMED,
        )
        delivery_svc.ensure_deliveries(order)
        d_a = Delivery.objects.get(order=order, vendor=self.vendor)
        delivery_svc.set_status(d_a, DeliveryStatus.PREPARING)

        variant_a = self.product.variants.first()
        variant_a.refresh_from_db()
        self.assertEqual(variant_a.stock, 7)
        variant_b = product_b.variants.first()
        variant_b.refresh_from_db()
        self.assertEqual(variant_b.stock, 4)  # vendor B untouched


class ConsumeStockForItemTests(TestCase):
    """Un-cancelling an item should only re-deduct if its order/vendor has
    already passed its trigger — otherwise it just waits, like any other item."""

    def setUp(self):
        self.vendor = make_vendor(wave_number="770004444")
        self.product = make_product(self.vendor, price="1000", stock=10)
        self.driver = make_driver(self.vendor)

    def test_uncancel_before_trigger_does_not_deduct(self):
        order = make_order(
            vendors_products=[(self.product, 2)], payment_method=PaymentMethod.CASH,
            payment_status=PaymentStatus.PENDING, status=OrderStatus.CONFIRMED,
        )
        item = order.items.get()
        item.status = OrderStatus.CANCELLED
        item.save(update_fields=["status"])
        item.status = OrderStatus.CONFIRMED
        item.save(update_fields=["status"])
        inventory.consume_stock_for_item(item)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 10)
        item.refresh_from_db()
        self.assertFalse(item.stock_deducted)

    def test_uncancel_after_wave_paid_deducts(self):
        order = make_order(
            vendors_products=[(self.product, 2)], payment_method=PaymentMethod.WAVE,
            payment_status=PaymentStatus.PAID, status=OrderStatus.CONFIRMED,
        )
        item = order.items.get()
        item.status = OrderStatus.CANCELLED
        item.save(update_fields=["status"])
        inventory.consume_stock_for_item(item)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 8)
        item.refresh_from_db()
        self.assertTrue(item.stock_deducted)

    def test_uncancel_after_cash_delivery_committed_deducts(self):
        order = make_order(
            vendors_products=[(self.product, 2)], payment_method=PaymentMethod.CASH,
            payment_status=PaymentStatus.PENDING, status=OrderStatus.CONFIRMED,
        )
        delivery_svc.ensure_deliveries(order)
        d = Delivery.objects.get(order=order, vendor=self.vendor)
        delivery_svc.set_status(d, DeliveryStatus.PREPARING)
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 8)

        item = order.items.get()
        item.status = OrderStatus.CANCELLED
        item.save(update_fields=["status"])
        inventory.restock_item(item)
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 10)

        item.status = OrderStatus.CONFIRMED
        item.save(update_fields=["status"])
        inventory.consume_stock_for_item(item)
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 8)


class PosSaleStockTests(TestCase):
    def test_pos_item_marked_deducted(self):
        """Exercises the same shape pos_sale creates (already PAID+DELIVERED,
        stock taken immediately, stock_deducted=True) without going through
        the HTTP action, then checks that flag makes it restockable like any
        other item."""
        vendor = make_vendor()
        product = make_product(vendor, price="500", stock=6)
        variant = product.variants.first()
        from catalog.models import Order, OrderChannel

        order = Order.objects.create(
            customer_name="Client comptoir", customer_phone="770000000",
            channel=OrderChannel.POS, payment_status=PaymentStatus.PAID,
            status=OrderStatus.DELIVERED, shipping_address="Vente en magasin",
            shipping_city=vendor.name, payment_method=PaymentMethod.CASH,
        )
        variant.stock -= 1
        variant.save(update_fields=["stock"])
        item = OrderItem.objects.create(
            order=order, product=product, variant=variant,
            unit_price=Decimal("500"), quantity=1, status=OrderStatus.DELIVERED,
            stock_deducted=True,
        )
        self.assertTrue(item.stock_deducted)
        # Cancelling a POS item must still give its stock back correctly.
        inventory.restock_item(item)
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 6)

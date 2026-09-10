from unittest.mock import patch

from django.test import TestCase

from catalog.models import (
    Delivery, DeliveryStatus, OrderStatus, SettlementStatus, VendorQuartierDefault,
)
from catalog.services import delivery as delivery_svc
from .factories import make_driver, make_order, make_product, make_vendor


class PerVendorDeliveryTests(TestCase):
    def setUp(self):
        self.v1 = make_vendor("Shop One", wave_number="770001122")
        self.v2 = make_vendor("Shop Two", wave_number="770003344")
        self.p1 = make_product(self.v1, price="4000")
        self.p2 = make_product(self.v2, price="2500")
        self.d1 = make_driver(self.v1, name="Modou")
        self.d2 = make_driver(self.v2, name="Awa")

    def test_multi_vendor_order_gets_one_delivery_per_vendor(self):
        order = make_order(
            vendors_products=[(self.p1, 1), (self.p2, 2)], status=OrderStatus.CONFIRMED
        )
        rows = delivery_svc.ensure_deliveries(order)
        self.assertEqual(len(rows), 2)
        self.assertEqual(Delivery.objects.filter(order=order).count(), 2)
        # idempotent
        delivery_svc.ensure_deliveries(order)
        self.assertEqual(Delivery.objects.filter(order=order).count(), 2)

    def test_cannot_assign_driver_from_another_vendor(self):
        order = make_order(vendors_products=[(self.p1, 1)], status=OrderStatus.CONFIRMED)
        d = delivery_svc.ensure_deliveries(order)[0]
        with self.assertRaises(delivery_svc.DeliveryError):
            delivery_svc.assign_driver(d, self.d2)  # d2 belongs to v2

    def test_quartier_default_auto_assigns(self):
        VendorQuartierDefault.objects.create(vendor=self.v1, quartier="Almadies", driver=self.d1)
        order = make_order(vendors_products=[(self.p1, 1)], status=OrderStatus.CONFIRMED)
        order.shipping_quartier = "Almadies"
        order.save(update_fields=["shipping_quartier"])
        d = delivery_svc.ensure_deliveries(order)[0]
        d.refresh_from_db()
        self.assertEqual(d.driver_id, self.d1.id)
        self.assertEqual(d.status, DeliveryStatus.ASSIGNED)

    @patch("catalog.services.wave.create_payout")
    def test_per_vendor_delivery_settles_only_that_vendor(self, mock_payout):
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded"}
        order = make_order(
            vendors_products=[(self.p1, 1), (self.p2, 1)], status=OrderStatus.CONFIRMED
        )
        deliveries = {d.vendor_id: d for d in delivery_svc.ensure_deliveries(order)}

        d = deliveries[self.v1.id]
        d = delivery_svc.assign_driver(d, self.d1)
        d = delivery_svc.set_status(d, DeliveryStatus.PICKED_UP)
        d = delivery_svc.set_status(d, DeliveryStatus.OUT_FOR_DELIVERY)
        with self.captureOnCommitCallbacks(execute=True):
            d = delivery_svc.set_status(d, DeliveryStatus.DELIVERED, recipient_name="X")

        order.refresh_from_db()
        # v1's items delivered, v2's not -> order still SHIPPED, not DELIVERED
        self.assertEqual(order.status, OrderStatus.SHIPPED)
        v1_items = order.items.filter(product__vendor=self.v1)
        self.assertTrue(all(i.status == OrderStatus.DELIVERED for i in v1_items))
        v2_items = order.items.filter(product__vendor=self.v2)
        self.assertFalse(any(i.status == OrderStatus.DELIVERED for i in v2_items))

        # only v1 settled
        self.assertTrue(
            order.settlements.filter(vendor=self.v1, status=SettlementStatus.PAID).exists()
        )
        self.assertFalse(order.settlements.filter(vendor=self.v2).exists())
        mock_payout.assert_called_once()

    def test_failed_then_retry(self):
        order = make_order(vendors_products=[(self.p1, 1)], status=OrderStatus.CONFIRMED)
        d = delivery_svc.ensure_deliveries(order)[0]
        d = delivery_svc.assign_driver(d, self.d1)
        d = delivery_svc.set_status(d, DeliveryStatus.PICKED_UP)
        d = delivery_svc.set_status(d, DeliveryStatus.OUT_FOR_DELIVERY)
        d = delivery_svc.set_status(d, DeliveryStatus.FAILED, failure_reason="Absent")
        self.assertEqual(d.status, DeliveryStatus.FAILED)
        d = delivery_svc.set_status(d, DeliveryStatus.OUT_FOR_DELIVERY)
        self.assertEqual(d.status, DeliveryStatus.OUT_FOR_DELIVERY)

    def test_preparing_no_driver_needed_then_pickup(self):
        order = make_order(vendors_products=[(self.p1, 1)], status=OrderStatus.CONFIRMED)
        d = delivery_svc.ensure_deliveries(order)[0]
        # can enter PREPARING with no livreur assigned
        d = delivery_svc.set_status(d, DeliveryStatus.PREPARING)
        self.assertEqual(d.status, DeliveryStatus.PREPARING)
        self.assertIsNotNone(d.preparing_at)
        # PICKED_UP still needs a livreur
        with self.assertRaises(delivery_svc.DeliveryError):
            delivery_svc.set_status(d, DeliveryStatus.PICKED_UP)
        d = delivery_svc.assign_driver(d, self.d1)
        d = delivery_svc.set_status(d, DeliveryStatus.PICKED_UP)
        self.assertEqual(d.status, DeliveryStatus.PICKED_UP)

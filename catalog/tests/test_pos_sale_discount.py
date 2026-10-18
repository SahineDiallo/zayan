"""pos_sale()'s discount support — added for the Caisse redesign's "Remise
commerciale" line item. Verifies the discount is clamped (never negative,
never more than the subtotal), reflected in order.total, and that
VendorOrderSerializer.vendor_total reports the discounted amount for a POS
sale (unlike an online multi-vendor order, a POS sale is always
single-vendor, so order.total IS this vendor's full total)."""
from decimal import Decimal

from rest_framework.test import APITestCase

from catalog.models import Order, OrderChannel
from catalog.tests.factories import make_product, make_vendor, make_vendor_owner


class PosSaleDiscountTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.product = make_product(self.vendor, price="10000", stock=20)
        self.variant = self.product.variants.first()

    def _sell(self, discount=None, quantity=2, item_discount=None):
        item = {
            "product_id": str(self.product.id), "variant_id": str(self.variant.id),
            "quantity": quantity, "price": "10000",
        }
        if item_discount is not None:
            item["discount"] = item_discount
        payload = {
            "vendor": str(self.vendor.id),
            "payment_method": "CASH",
            "items": [item],
        }
        if discount is not None:
            payload["discount"] = discount
        return self.client.post("/api/orders/pos_sale/", payload, format="json")

    def test_sale_without_discount_is_unaffected(self):
        r = self._sell()
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(float(r.data["vendor_total"]), 20000.0)
        order = Order.objects.get(order_number=r.data["order_number"])
        self.assertEqual(order.discount, Decimal("0"))
        self.assertEqual(order.total, Decimal("20000"))

    def test_discount_reduces_total(self):
        r = self._sell(discount="3000")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(float(r.data["vendor_total"]), 17000.0)
        order = Order.objects.get(order_number=r.data["order_number"])
        self.assertEqual(order.subtotal, Decimal("20000"))
        self.assertEqual(order.discount, Decimal("3000"))
        self.assertEqual(order.total, Decimal("17000"))

    def test_discount_cannot_exceed_subtotal(self):
        """A discount larger than the sale itself must be clamped to the
        subtotal, not produce a negative total."""
        r = self._sell(discount="999999")
        self.assertEqual(r.status_code, 201, r.content)
        order = Order.objects.get(order_number=r.data["order_number"])
        self.assertEqual(order.discount, Decimal("20000"))
        self.assertEqual(order.total, Decimal("0"))
        self.assertEqual(float(r.data["vendor_total"]), 0.0)

    def test_negative_discount_is_clamped_to_zero(self):
        r = self._sell(discount="-500")
        self.assertEqual(r.status_code, 201, r.content)
        order = Order.objects.get(order_number=r.data["order_number"])
        self.assertEqual(order.discount, Decimal("0"))
        self.assertEqual(order.total, Decimal("20000"))

    def test_pos_order_channel_is_set(self):
        r = self._sell(discount="1000")
        self.assertEqual(r.status_code, 201, r.content)
        order = Order.objects.get(order_number=r.data["order_number"])
        self.assertEqual(order.channel, OrderChannel.POS)

    def test_per_line_discount_reduces_line_total_and_order_subtotal(self):
        """2 units @ 10000 = 20000 gross, minus a 1500F line remise -> 18500
        line_total, which becomes the order's subtotal (no order-level
        discount in this case)."""
        r = self._sell(item_discount="1500")
        self.assertEqual(r.status_code, 201, r.content)
        order = Order.objects.get(order_number=r.data["order_number"])
        item = order.items.get()
        self.assertEqual(item.discount_amount, Decimal("1500"))
        self.assertEqual(item.line_total, Decimal("18500"))
        self.assertEqual(order.subtotal, Decimal("18500"))
        self.assertEqual(order.total, Decimal("18500"))

    def test_per_line_and_order_level_discounts_both_apply_independently(self):
        """1500F off the line AND 1000F off the whole order both land —
        18500 (post-line-discount subtotal) - 1000 (order discount) = 17500."""
        r = self._sell(item_discount="1500", discount="1000")
        self.assertEqual(r.status_code, 201, r.content)
        order = Order.objects.get(order_number=r.data["order_number"])
        item = order.items.get()
        self.assertEqual(item.discount_amount, Decimal("1500"))
        self.assertEqual(item.line_total, Decimal("18500"))
        self.assertEqual(order.subtotal, Decimal("18500"))
        self.assertEqual(order.discount, Decimal("1000"))
        self.assertEqual(order.total, Decimal("17500"))

    def test_per_line_discount_cannot_exceed_that_lines_own_gross(self):
        """A per-line discount larger than that line's own gross (20000) is
        clamped to the line's gross, not the whole order's subtotal —
        OrderItem.save()'s own clamp, independent of pos_sale's order-level
        clamp."""
        r = self._sell(item_discount="999999")
        self.assertEqual(r.status_code, 201, r.content)
        order = Order.objects.get(order_number=r.data["order_number"])
        item = order.items.get()
        self.assertEqual(item.discount_amount, Decimal("20000"))
        self.assertEqual(item.line_total, Decimal("0"))
        self.assertEqual(order.subtotal, Decimal("0"))

    def test_negative_per_line_discount_is_clamped_to_zero(self):
        r = self._sell(item_discount="-500")
        self.assertEqual(r.status_code, 201, r.content)
        order = Order.objects.get(order_number=r.data["order_number"])
        item = order.items.get()
        self.assertEqual(item.discount_amount, Decimal("0"))
        self.assertEqual(item.line_total, Decimal("20000"))

    def test_no_item_discount_defaults_to_zero(self):
        r = self._sell()
        order = Order.objects.get(order_number=r.data["order_number"])
        item = order.items.get()
        self.assertEqual(item.discount_amount, Decimal("0"))

    def test_online_order_vendor_total_still_sums_items_ignoring_discount(self):
        """Sanity check that the vendor_total change only affects POS orders
        — an online order (potentially multi-vendor) must keep using the
        plain items-sum, never order.total."""
        from catalog.models import OrderItem, OrderStatus, PaymentMethod, PaymentStatus
        order = Order.objects.create(
            customer_name="Client", customer_phone="770000000",
            shipping_address="1 rue test", shipping_city="Dakar",
            channel=OrderChannel.ONLINE, payment_method=PaymentMethod.CASH,
            payment_status=PaymentStatus.PENDING, status=OrderStatus.PENDING,
            discount=Decimal("500"),  # set directly, unrelated to this vendor's slice
        )
        OrderItem.objects.create(
            order=order, product=self.product, variant=self.variant,
            product_name=self.product.name, unit_price=Decimal("10000"), quantity=1,
            status=OrderStatus.PENDING,
        )
        order.subtotal = Decimal("10000")
        order.total = Decimal("9500")  # reflects the discount, but only globally
        order.save()

        from catalog.serializers import VendorOrderSerializer
        data = VendorOrderSerializer(order, context={"vendor_ids": {self.vendor.id}}).data
        # Must be the item sum (10000), NOT order.total (9500) — this
        # vendor's own slice was never actually discounted.
        self.assertEqual(float(data["vendor_total"]), 10000.0)

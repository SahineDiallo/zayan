"""Delivery fee must come from each vendor's own config, never a flat
platform-wide guess — see catalog.services.shipping. Unconfigured or
multi-vendor carts show "à discuter avec le livreur" instead of a number.
"""
from decimal import Decimal

from rest_framework.test import APITestCase

from catalog.services.shipping import compute_shipping
from vendors.models import VendorDeliveryZone
from .factories import make_product, make_vendor


class ComputeShippingTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()

    def test_free_above_threshold_regardless_of_config(self):
        self.vendor.default_delivery_fee = Decimal("2000")
        self.vendor.save()
        fee, tbd = compute_shipping([self.vendor.id], subtotal=Decimal("50000"))
        self.assertEqual(fee, Decimal("0"))
        self.assertFalse(tbd)

    def test_single_vendor_no_config_is_to_be_discussed(self):
        fee, tbd = compute_shipping([self.vendor.id], subtotal=Decimal("1000"))
        self.assertEqual(fee, Decimal("0"))
        self.assertTrue(tbd)

    def test_single_vendor_default_fee_is_used(self):
        self.vendor.default_delivery_fee = Decimal("1500")
        self.vendor.save()
        fee, tbd = compute_shipping([self.vendor.id], subtotal=Decimal("1000"))
        self.assertEqual(fee, Decimal("1500"))
        self.assertFalse(tbd)

    def test_matching_zone_fee_wins_over_default(self):
        self.vendor.default_delivery_fee = Decimal("1500")
        self.vendor.save()
        VendorDeliveryZone.objects.create(vendor=self.vendor, zone_name="Plateau", fee=Decimal("800"))
        fee, tbd = compute_shipping([self.vendor.id], subtotal=Decimal("1000"), quartier="plateau")
        self.assertEqual(fee, Decimal("800"))
        self.assertFalse(tbd)

    def test_unmatched_quartier_falls_back_to_default_fee(self):
        self.vendor.default_delivery_fee = Decimal("1500")
        self.vendor.save()
        VendorDeliveryZone.objects.create(vendor=self.vendor, zone_name="Plateau", fee=Decimal("800"))
        fee, tbd = compute_shipping([self.vendor.id], subtotal=Decimal("1000"), quartier="Ouakam")
        self.assertEqual(fee, Decimal("1500"))
        self.assertFalse(tbd)

    def test_two_vendors_is_to_be_discussed_even_if_both_configured(self):
        v2 = make_vendor()
        self.vendor.default_delivery_fee = Decimal("1500")
        self.vendor.save()
        v2.default_delivery_fee = Decimal("1000")
        v2.save()
        fee, tbd = compute_shipping([self.vendor.id, v2.id], subtotal=Decimal("1000"))
        self.assertEqual(fee, Decimal("0"))
        self.assertTrue(tbd)

    def test_no_vendor_is_to_be_discussed(self):
        fee, tbd = compute_shipping([], subtotal=Decimal("1000"))
        self.assertEqual(fee, Decimal("0"))
        self.assertTrue(tbd)


class OrderCreateShippingTests(APITestCase):
    """End-to-end through the real checkout endpoint — the client can no
    longer dictate the delivery fee it's charged."""

    def _order_payload(self, items, **overrides):
        payload = {
            "customer_name": "Awa Diop",
            "customer_phone": "770000000",
            "payment_method": "CASH",
            "shipping_quartier": "Plateau",
            "items": items,
            # A spoofed client-side shipping_cost/subtotal/total must be ignored.
            "shipping_cost": "999999",
            "subtotal": "1",
            "total": "1",
        }
        payload.update(overrides)
        return payload

    def test_single_vendor_configured_fee_is_charged(self):
        vendor = make_vendor()
        vendor.default_delivery_fee = Decimal("1200")
        vendor.save()
        product = make_product(vendor, price="3000")
        variant = product.variants.first()

        r = self.client.post("/api/orders/", self._order_payload([
            {"product_id": str(product.id), "variant_id": str(variant.id), "quantity": 1, "price": "3000"},
        ]), format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Decimal(r.data["shipping_cost"]), Decimal("1200"))
        self.assertFalse(r.data["shipping_cost_tbd"])
        self.assertEqual(Decimal(r.data["subtotal"]), Decimal("3000"))
        self.assertEqual(Decimal(r.data["total"]), Decimal("4200"))

    def test_single_vendor_unconfigured_is_to_be_discussed(self):
        vendor = make_vendor()
        product = make_product(vendor, price="3000")
        variant = product.variants.first()

        r = self.client.post("/api/orders/", self._order_payload([
            {"product_id": str(product.id), "variant_id": str(variant.id), "quantity": 1, "price": "3000"},
        ]), format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Decimal(r.data["shipping_cost"]), Decimal("0"))
        self.assertTrue(r.data["shipping_cost_tbd"])
        self.assertEqual(Decimal(r.data["total"]), Decimal("3000"))

    def test_two_vendor_cart_is_to_be_discussed_even_when_both_configured(self):
        v1, v2 = make_vendor(), make_vendor()
        v1.default_delivery_fee = Decimal("1200")
        v1.save()
        v2.default_delivery_fee = Decimal("1000")
        v2.save()
        p1, p2 = make_product(v1, price="2000"), make_product(v2, price="1500")

        r = self.client.post("/api/orders/", self._order_payload([
            {"product_id": str(p1.id), "variant_id": str(p1.variants.first().id), "quantity": 1, "price": "2000"},
            {"product_id": str(p2.id), "variant_id": str(p2.variants.first().id), "quantity": 1, "price": "1500"},
        ]), format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Decimal(r.data["shipping_cost"]), Decimal("0"))
        self.assertTrue(r.data["shipping_cost_tbd"])

    def test_free_shipping_above_threshold_overrides_config(self):
        vendor = make_vendor()
        vendor.default_delivery_fee = Decimal("1200")
        vendor.save()
        product = make_product(vendor, price="60000")
        variant = product.variants.first()

        r = self.client.post("/api/orders/", self._order_payload([
            {"product_id": str(product.id), "variant_id": str(variant.id), "quantity": 1, "price": "60000"},
        ]), format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Decimal(r.data["shipping_cost"]), Decimal("0"))
        self.assertFalse(r.data["shipping_cost_tbd"])


class ShippingEstimateEndpointTests(APITestCase):
    """The pre-checkout preview the cart/checkout pages call — same logic,
    exposed for display before an order actually exists."""

    def test_matches_real_order_outcome(self):
        vendor = make_vendor()
        vendor.default_delivery_fee = Decimal("1200")
        vendor.save()
        product = make_product(vendor, price="3000")

        r = self.client.post("/api/products-check/shipping-estimate/", {
            "items": [{"product_id": str(product.id), "variant_id": None, "quantity": 1}],
            "quartier": "",
        }, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(Decimal(r.data["fee"]), Decimal("1200"))
        self.assertFalse(r.data["to_be_discussed"])

    def test_unconfigured_vendor_is_to_be_discussed(self):
        vendor = make_vendor()
        product = make_product(vendor, price="3000")

        r = self.client.post("/api/products-check/shipping-estimate/", {
            "items": [{"product_id": str(product.id), "variant_id": None, "quantity": 1}],
        }, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(r.data["to_be_discussed"])

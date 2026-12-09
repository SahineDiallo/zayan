"""Zones de livraison choisies par la boutique : seules elles sont proposées
à la commande, et le serveur refuse une autre zone. Pas limité à Dakar."""
from decimal import Decimal

from rest_framework.test import APITestCase

from catalog.models import Order
from catalog.services.shipping import available_zones, zone_is_served
from catalog.tests.factories import make_product, make_vendor
from vendors.models import VendorDeliveryZone


class DeliveryZoneTests(APITestCase):
    def setUp(self):
        self.shop = make_vendor("Zayden")
        self.product = make_product(self.shop, price="1000", stock=5)

    def _zones(self, vendor, *pairs):
        for name, fee in pairs:
            VendorDeliveryZone.objects.create(vendor=vendor, zone_name=name, fee=Decimal(fee))

    def _order(self, quartier, products=None):
        items = [{"product_id": str(p.id), "variant_id": str(p.variants.first().id), "quantity": 1}
                 for p in (products or [self.product])]
        return self.client.post("/api/orders/", {
            "customer_name": "Awa", "customer_phone": "770000000", "payment_method": "CASH",
            "shipping_quartier": quartier, "shipping_city": quartier, "items": items,
        }, format="json")

    def test_no_zone_defined_means_no_restriction(self):
        self.assertIsNone(available_zones({self.shop.id}))
        self.assertEqual(self._order("Plateau").status_code, 201)

    def test_only_chosen_zones_and_outside_dakar(self):
        self._zones(self.shop, ("Thiès", "2000"), ("Mbour", "3000"), ("Plateau", "1000"))
        names = [z["name"] for z in available_zones({self.shop.id})]
        self.assertEqual(names, ["Mbour", "Plateau", "Thiès"])
        r = self._order("Thiès")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(Decimal(str(r.data["shipping_cost"])), Decimal("2000"))

    def test_zone_not_served_is_refused(self):
        self._zones(self.shop, ("Thiès", "2000"))
        r = self._order("Ziguinchor")
        self.assertEqual(r.status_code, 400)
        self.assertIn("ne livre pas", r.data["error"])
        self.assertEqual(Order.objects.count(), 0)

    def test_matching_ignores_case_and_spaces(self):
        self._zones(self.shop, ("Saint-Louis", "2500"))
        self.assertTrue(zone_is_served({self.shop.id}, "  saint-louis ")[0])

    def test_two_shops_common_zones_only(self):
        other = make_vendor("Karité")
        p2 = make_product(other, price="500")
        self._zones(self.shop, ("Thiès", "2000"), ("Plateau", "1000"))
        self._zones(other, ("Plateau", "1500"), ("Mbour", "3000"))
        zones = available_zones({self.shop.id, other.id})
        self.assertEqual([z["name"] for z in zones], ["Plateau"])
        self.assertEqual(self._order("Thiès", [self.product, p2]).status_code, 400)
        self.assertEqual(self._order("Plateau", [self.product, p2]).status_code, 201)

    def test_no_common_zone_explains_to_order_separately(self):
        other = make_vendor("Karité")
        p2 = make_product(other, price="500")
        self._zones(self.shop, ("Thiès", "2000"))
        self._zones(other, ("Mbour", "3000"))
        r = self._order("Thiès", [self.product, p2])
        self.assertEqual(r.status_code, 400)
        self.assertIn("commande séparée", r.data["error"])

    def test_estimate_lists_the_shop_zones_with_fees(self):
        self._zones(self.shop, ("Thiès", "2000"))
        r = self.client.post("/api/products-check/shipping-estimate/", {
            "items": [{"product_id": str(self.product.id), "variant_id": None, "quantity": 1}], "quartier": "",
        }, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["zones"], [{"name": "Thiès", "fee": "2000.00"}])

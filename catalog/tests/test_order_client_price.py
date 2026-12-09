"""Le prix d'une ligne de commande en ligne vient de la base, jamais du
navigateur : sinon un acheteur paie 1 FCFA un produit à 15 000 FCFA, Wave
encaisse 1 FCFA et le vendeur est reversé sur cette base."""
from decimal import Decimal

from rest_framework.test import APITestCase

from catalog.models import Order, ProductVariant
from catalog.tests.factories import make_product, make_vendor


class OrderServerPriceTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()

    def _order(self, items, method="WAVE"):
        return self.client.post("/api/orders/", {
            "customer_name": "Test", "customer_phone": "770000000",
            "payment_method": method, "items": items,
        }, format="json")

    def _line(self, product, variant=None, qty=1, price=1):
        return {"product_id": str(product.id), "variant_id": str(variant.id) if variant else None,
                "quantity": qty, "price": price}

    def test_client_supplied_price_is_ignored(self):
        product = make_product(self.vendor, price="15000", stock=5)
        resp = self._order([self._line(product, product.variants.first(), price=1)])
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(Decimal(str(resp.data["subtotal"])), Decimal("15000"))

    def test_promo_price_is_applied(self):
        product = make_product(self.vendor, price="15000", promo="12500", stock=5)
        resp = self._order([self._line(product, product.variants.first(), qty=2, price=1)])
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(Decimal(str(resp.data["subtotal"])), Decimal("25000"))

    def test_promo_above_normal_price_is_not_charged(self):
        product = make_product(self.vendor, price="5000", promo="9000", stock=5)
        resp = self._order([self._line(product, product.variants.first())])
        self.assertEqual(Decimal(str(resp.data["subtotal"])), Decimal("5000"))

    def test_missing_variant_uses_the_single_active_variant(self):
        product = make_product(self.vendor, price="4000", stock=5)
        resp = self._order([self._line(product, None, price=1)])
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(Decimal(str(resp.data["subtotal"])), Decimal("4000"))

    def test_missing_variant_with_several_variants_is_refused(self):
        product = make_product(self.vendor, price="4000", stock=5)
        ProductVariant.objects.create(product=product, price=Decimal("6000"), stock=5, is_active=True)
        resp = self._order([self._line(product, None)])
        self.assertEqual(resp.status_code, 400)
        self.assertFalse(Order.objects.exists())

    def test_variant_of_another_product_is_refused(self):
        cheap = make_product(self.vendor, price="100", stock=5)
        dear = make_product(self.vendor, price="15000", stock=5)
        resp = self._order([self._line(dear, cheap.variants.first())])
        self.assertEqual(resp.status_code, 400)
        self.assertFalse(Order.objects.exists())

    def test_zero_or_negative_quantity_is_refused(self):
        product = make_product(self.vendor, price="1000", stock=5)
        for qty in (0, -3, "abc"):
            resp = self._order([self._line(product, product.variants.first(), qty=qty)])
            self.assertEqual(resp.status_code, 400, qty)
        self.assertFalse(Order.objects.exists())

    def test_archived_product_cannot_be_ordered(self):
        product = make_product(self.vendor, price="1000", stock=5)
        product.is_archived = True
        product.save(update_fields=["is_archived"])
        resp = self._order([self._line(product, product.variants.first())])
        self.assertEqual(resp.status_code, 400)

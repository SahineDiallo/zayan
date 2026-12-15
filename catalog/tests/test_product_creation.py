"""Création d'un produit depuis l'espace vendeur : le produit, son prix, son
stock et son code-barres partent en un seul envoi. Soit tout est créé, soit
rien : un échec ne laisse plus de produit sans prix ni de doublon."""
from rest_framework.test import APITestCase

from catalog.models import Product, ProductVariant
from catalog.tests.factories import make_category, make_product, make_vendor, make_vendor_owner


class ProductCreationTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.category = make_category()

    def _payload(self, **overrides):
        payload = {
            "name": "Savon au karité",
            "description": "<p>Doux pour la peau.</p>",
            "category_pkId": str(self.category.id),
            "vendor": str(self.vendor.id),
            "default_variant": {"price": "2500", "stock": 12, "barcode": "3017620422003"},
        }
        payload.update(overrides)
        return payload

    def test_product_and_its_price_are_created_together(self):
        r = self.client.post("/api/products/", self._payload(), format="json")
        self.assertEqual(r.status_code, 201, r.content)
        product = Product.objects.get(id=r.data["pkId"])
        variant = product.variants.get()
        self.assertEqual(variant.price, 2500)
        self.assertEqual(variant.stock, 12)
        self.assertEqual(variant.barcode, "3017620422003")
        self.assertEqual(len(r.data["variants"]), 1)

    def test_barcode_already_used_creates_nothing(self):
        other = make_product(self.vendor, name="Autre")
        ProductVariant.objects.filter(product=other).update(barcode="3017620422003")
        r = self.client.post("/api/products/", self._payload(), format="json")
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("default_variant", r.data)
        self.assertFalse(Product.objects.filter(name="Savon au karité").exists())

    def test_zero_price_is_refused(self):
        payload = self._payload(default_variant={"price": "0", "stock": 1})
        r = self.client.post("/api/products/", payload, format="json")
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("price", r.data["default_variant"])
        self.assertFalse(Product.objects.filter(name="Savon au karité").exists())

    def test_azerty_barcode_is_normalized(self):
        payload = self._payload(default_variant={"price": "1000", "stock": 0, "barcode": "&é\"'(-è_çà"})
        r = self.client.post("/api/products/", payload, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Product.objects.get(id=r.data["pkId"]).variants.get().barcode, "1234567890")

    def test_empty_barcode_gets_generated(self):
        payload = self._payload(default_variant={"price": "1000", "stock": 0, "barcode": ""})
        r = self.client.post("/api/products/", payload, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertTrue(Product.objects.get(id=r.data["pkId"]).variants.get().barcode)

    def test_description_is_optional(self):
        payload = self._payload()
        del payload["description"]
        r = self.client.post("/api/products/", payload, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Product.objects.get(id=r.data["pkId"]).description, "")

    def test_creation_without_variant_still_works(self):
        """Les autres clients (import, administration) créent leurs variantes à part."""
        payload = self._payload()
        del payload["default_variant"]
        r = self.client.post("/api/products/", payload, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertFalse(Product.objects.get(id=r.data["pkId"]).variants.exists())


class VariantPriceTests(APITestCase):
    """Sur la fiche du produit aussi, un prix à 0 FCFA est refusé."""

    def setUp(self):
        self.vendor = make_vendor()
        self.client.force_authenticate(make_vendor_owner(self.vendor))
        self.variant = make_product(self.vendor, price="1500").variants.get()

    def test_zero_price_update_is_refused(self):
        r = self.client.patch(f"/api/variants/{self.variant.pk}/", {"price": "0"}, format="json")
        self.assertEqual(r.status_code, 400, r.content)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.price, 1500)

    def test_stock_update_without_price_still_works(self):
        r = self.client.patch(f"/api/variants/{self.variant.pk}/", {"stock": 3}, format="json")
        self.assertEqual(r.status_code, 200, r.content)

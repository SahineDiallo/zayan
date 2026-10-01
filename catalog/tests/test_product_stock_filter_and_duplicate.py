"""Produits page backend support: stock-status filtering/sorting and SKU
search on /api/products/mine/, plus the /duplicate/ action — added to back
the Merchant Cockpit Produits & Stocks redesign."""
from rest_framework.test import APITestCase

from catalog.models import Product, ProductVariant
from catalog.tests.factories import make_product, make_vendor, make_vendor_owner


class ProductStockFilterTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def _names(self, response):
        results = response.data["results"] if isinstance(response.data, dict) else response.data
        return [p["name"] for p in results]

    def test_stock_status_out_returns_only_zero_stock(self):
        make_product(self.vendor, name="En stock", stock=10)
        make_product(self.vendor, name="Épuisé", stock=0)

        r = self.client.get("/api/products/mine/?stock_status=out")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._names(r), ["Épuisé"])

    def test_stock_status_low_excludes_zero_and_healthy_stock(self):
        make_product(self.vendor, name="Épuisé", stock=0)
        make_product(self.vendor, name="Faible", stock=3)
        make_product(self.vendor, name="Sain", stock=50)

        r = self.client.get("/api/products/mine/?stock_status=low")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._names(r), ["Faible"])

    def test_stock_status_in_stock_excludes_low_and_out(self):
        make_product(self.vendor, name="Épuisé", stock=0)
        make_product(self.vendor, name="Faible", stock=3)
        make_product(self.vendor, name="Sain", stock=50)

        r = self.client.get("/api/products/mine/?stock_status=in_stock")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._names(r), ["Sain"])

    def test_stock_total_sums_across_variants_for_variable_products(self):
        """A product with multiple variants must be classified by its total
        stock across all variants, not any single variant's stock."""
        product = make_product(self.vendor, name="Multi-variante", stock=2)
        ProductVariant.objects.create(product=product, price="1000", stock=1, is_active=True)
        ProductVariant.objects.create(product=product, price="1000", stock=1, is_active=True)
        # Total stock = 2 + 1 + 1 = 4, which is "low" (>0, <5), not "out".

        r_out = self.client.get("/api/products/mine/?stock_status=out")
        self.assertNotIn("Multi-variante", self._names(r_out))

        r_low = self.client.get("/api/products/mine/?stock_status=low")
        self.assertIn("Multi-variante", self._names(r_low))

    def test_ordering_by_stock_total_ascending(self):
        make_product(self.vendor, name="C", stock=30)
        make_product(self.vendor, name="A", stock=5)
        make_product(self.vendor, name="B", stock=15)

        r = self.client.get("/api/products/mine/?ordering=stock_total")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._names(r), ["A", "B", "C"])

    def test_ordering_by_stock_total_descending(self):
        make_product(self.vendor, name="C", stock=30)
        make_product(self.vendor, name="A", stock=5)
        make_product(self.vendor, name="B", stock=15)

        r = self.client.get("/api/products/mine/?ordering=-stock_total")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._names(r), ["C", "B", "A"])

    def test_search_matches_product_sku(self):
        product = make_product(self.vendor, name="Sans rapport")
        product.sku = "ZAY-XYZ-99"
        product.save(update_fields=["sku"])
        make_product(self.vendor, name="Autre produit")

        r = self.client.get("/api/products/mine/?search=ZAY-XYZ-99")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._names(r), ["Sans rapport"])

    def test_search_matches_variant_sku(self):
        product = make_product(self.vendor, name="Produit A")
        product.variants.update(sku="VAR-SKU-42")
        make_product(self.vendor, name="Produit B")

        r = self.client.get("/api/products/mine/?search=VAR-SKU-42")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._names(r), ["Produit A"])

    def test_search_by_sku_does_not_duplicate_rows_for_multi_variant_product(self):
        """A product with several variants sharing no matching SKU string
        must not appear more than once even though the search joins variants."""
        product = make_product(self.vendor, name="Produit Multi")
        product.sku = "MATCH-ME"
        product.save(update_fields=["sku"])
        ProductVariant.objects.create(product=product, price="1000", stock=1, is_active=True)
        ProductVariant.objects.create(product=product, price="1000", stock=1, is_active=True)

        r = self.client.get("/api/products/mine/?search=MATCH-ME")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._names(r), ["Produit Multi"])

    def test_other_vendor_products_never_returned(self):
        other_vendor = make_vendor()
        make_product(other_vendor, name="Pas le mien", stock=0)
        make_product(self.vendor, name="Le mien", stock=0)

        r = self.client.get("/api/products/mine/?stock_status=out")
        self.assertEqual(self._names(r), ["Le mien"])


class ProductDuplicateTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def test_duplicate_creates_new_product_with_copie_suffix(self):
        product = make_product(self.vendor, name="Original", price="5000", stock=20)
        product.sku = "ORIG-1"
        product.save(update_fields=["sku"])

        r = self.client.post(f"/api/products/{product.slug}/duplicate/")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.data["name"], "Original (copie)")
        self.assertNotEqual(r.data["slug"], product.slug)

    def test_duplicate_starts_inactive_with_zero_stock_and_gets_its_own_sku(self):
        """The clone is a draft the vendor must review — it must never go
        live automatically with the original's stock count (that stock is
        physically still with the original product, not duplicated). Its
        variant's sku/barcode are freshly auto-generated (not copied, and
        not left blank), same as any other newly created variant — a cloned
        listing still needs its own distinct scannable identity."""
        product = make_product(self.vendor, name="Original", stock=20)
        original_sku = product.variants.first().sku

        r = self.client.post(f"/api/products/{product.slug}/duplicate/")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertFalse(r.data["is_active"])
        self.assertEqual(r.data["sku"], "")
        self.assertEqual(len(r.data["variants"]), 1)
        self.assertEqual(r.data["variants"][0]["stock"], 0)
        self.assertIsNotNone(r.data["variants"][0]["sku"])
        self.assertNotEqual(r.data["variants"][0]["sku"], original_sku)

    def test_duplicate_copies_price_and_category(self):
        product = make_product(self.vendor, name="Original", price="7500")

        r = self.client.post(f"/api/products/{product.slug}/duplicate/")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(float(r.data["variants"][0]["price"]), 7500.0)
        self.assertEqual(r.data["category"]["pkId"], str(product.category.id))

    def test_duplicate_original_untouched(self):
        product = make_product(self.vendor, name="Original", stock=20)
        original_variant_count = product.variants.count()

        self.client.post(f"/api/products/{product.slug}/duplicate/")

        product.refresh_from_db()
        self.assertEqual(product.name, "Original")
        self.assertEqual(product.variants.count(), original_variant_count)
        self.assertEqual(product.variants.first().stock, 20)

    def test_duplicate_multi_variant_product_copies_every_variant(self):
        product = make_product(self.vendor, name="Multi", stock=5)
        ProductVariant.objects.create(product=product, price="1000", stock=3, size="M", is_active=True)
        ProductVariant.objects.create(product=product, price="1200", stock=7, size="L", is_active=True)

        r = self.client.post(f"/api/products/{product.slug}/duplicate/")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(len(r.data["variants"]), 3)
        self.assertTrue(all(v["stock"] == 0 for v in r.data["variants"]))

    def test_other_vendors_staff_cannot_duplicate(self):
        other_vendor = make_vendor()
        other_owner = make_vendor_owner(other_vendor)
        product = make_product(self.vendor, name="Original")

        self.client.force_authenticate(other_owner)
        r = self.client.post(f"/api/products/{product.slug}/duplicate/")
        self.assertEqual(r.status_code, 403)
        self.assertEqual(Product.objects.filter(name__startswith="Original").count(), 1)

    def test_anonymous_cannot_duplicate(self):
        product = make_product(self.vendor, name="Original")
        self.client.force_authenticate(None)
        r = self.client.post(f"/api/products/{product.slug}/duplicate/")
        self.assertIn(r.status_code, (401, 403))

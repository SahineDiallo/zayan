"""ProductVariant.barcode — auto-generated EAN-13 when left blank, real
uniqueness enforcement, and the POS/product-form "scan to find" lookup
(ProductViewSet.lookup_barcode)."""
from rest_framework.test import APITestCase

from catalog.models import ProductVariant
from .factories import make_product, make_vendor, make_vendor_owner


def _ean13_is_valid(code):
    if len(code) != 13 or not code.isdigit():
        return False
    total = sum(int(d) * (1 if i % 2 == 0 else 3) for i, d in enumerate(code[:12]))
    check = (10 - (total % 10)) % 10
    return check == int(code[12])


class BarcodeAutoGenerationTests(APITestCase):
    def test_blank_barcode_is_auto_generated_as_valid_ean13(self):
        vendor = make_vendor()
        product = make_product(vendor)
        variant = product.variants.first()
        self.assertIsNotNone(variant.barcode)
        self.assertTrue(_ean13_is_valid(variant.barcode), variant.barcode)

    def test_explicit_barcode_is_kept(self):
        vendor = make_vendor()
        product = make_product(vendor)
        variant = ProductVariant.objects.create(product=product, price="5000", stock=5, barcode="1234567890123")
        self.assertEqual(variant.barcode, "1234567890123")

    def test_generated_barcodes_are_unique_across_variants(self):
        vendor = make_vendor()
        product = make_product(vendor)
        codes = set()
        for _ in range(20):
            v = ProductVariant.objects.create(product=product, price="1000", stock=1)
            codes.add(v.barcode)
        self.assertEqual(len(codes), 20)


class LookupBarcodeAPITests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.product = make_product(self.vendor, price="5000")
        self.variant = self.product.variants.first()
        self.variant.barcode = "2001234500009"
        self.variant.save(update_fields=["barcode"])

    def test_finds_product_by_exact_barcode(self):
        r = self.client.get('/api/products/lookup_barcode/?barcode=2001234500009')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['slug'], self.product.slug)

    def test_404_for_unknown_barcode(self):
        r = self.client.get('/api/products/lookup_barcode/?barcode=9999999999999')
        self.assertEqual(r.status_code, 404, r.content)

    def test_requires_barcode_param(self):
        r = self.client.get('/api/products/lookup_barcode/')
        self.assertEqual(r.status_code, 400, r.content)

    def test_cannot_find_other_vendors_product(self):
        other_owner = make_vendor_owner(make_vendor())
        self.client.force_authenticate(other_owner)
        r = self.client.get('/api/products/lookup_barcode/?barcode=2001234500009')
        self.assertEqual(r.status_code, 404, r.content)

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        r = self.client.get('/api/products/lookup_barcode/?barcode=2001234500009')
        self.assertIn(r.status_code, (401, 403))

    def test_response_exposes_stock_and_is_active_for_the_matched_variant(self):
        # The POS relies on these two fields to decide whether a scan should
        # actually be added to the sale (not sellable if inactive or out of
        # stock) — a regression here would silently let a scan add a dead
        # item to a sale, or wrongly block a sellable one.
        self.variant.stock = 7
        self.variant.is_active = True
        self.variant.save(update_fields=["stock", "is_active"])
        r = self.client.get('/api/products/lookup_barcode/?barcode=2001234500009')
        matched = next(v for v in r.data['variants'] if v['barcode'] == '2001234500009')
        self.assertEqual(matched['stock'], 7)
        self.assertTrue(matched['is_active'])

    def test_finds_an_inactive_variant_too(self):
        # Deliberate: lookup_barcode is also used by the "new product" page
        # to detect "this barcode already belongs to a product" before
        # creating a duplicate — that check must still work even if the
        # existing product was deactivated, so is_active is surfaced to the
        # caller to decide what to do, not filtered out here.
        self.variant.is_active = False
        self.variant.save(update_fields=["is_active"])
        r = self.client.get('/api/products/lookup_barcode/?barcode=2001234500009')
        self.assertEqual(r.status_code, 200, r.content)
        matched = next(v for v in r.data['variants'] if v['barcode'] == '2001234500009')
        self.assertFalse(matched['is_active'])


class VariantBarcodeSerializerTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.product = make_product(self.vendor, price="5000")
        self.variant = self.product.variants.first()

    def test_cannot_set_duplicate_barcode(self):
        other = ProductVariant.objects.create(product=self.product, price="2000", stock=1, barcode="2009999999990")
        r = self.client.patch(f'/api/variants/{self.variant.id}/', {"barcode": "2009999999990"}, format="json")
        self.assertEqual(r.status_code, 400, r.content)

    def test_clearing_barcode_sets_it_to_null_not_empty_string(self):
        self.variant.barcode = "2001111111115"
        self.variant.save(update_fields=["barcode"])
        r = self.client.patch(f'/api/variants/{self.variant.id}/', {"barcode": ""}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.variant.refresh_from_db()
        self.assertIsNone(self.variant.barcode)


# « 2001234500009 » tapé à la douchette sur un clavier AZERTY.
AZERTY_TYPED = 'éàà&é"\'(ààààç'


class AzertyBarcodeTests(APITestCase):
    """Une douchette réglée en QWERTY sur un ordinateur AZERTY tape « & » pour
    « 1 », « é » pour « 2 »… Le serveur remet ces codes en chiffres."""

    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.product = make_product(self.vendor, price="5000")
        self.variant = self.product.variants.first()

    def test_normalize_barcode(self):
        from catalog.models import normalize_barcode

        self.assertEqual(normalize_barcode(AZERTY_TYPED), "2001234500009")
        self.assertEqual(normalize_barcode(" 2001234500009 "), "2001234500009")
        self.assertEqual(normalize_barcode("AB-1234"), "AB-1234")
        self.assertEqual(normalize_barcode("12-34"), "12-34")

    def test_lookup_accepts_azerty_typed_code(self):
        self.variant.barcode = "2001234500009"
        self.variant.save(update_fields=["barcode"])
        r = self.client.get('/api/products/lookup_barcode/', {"barcode": AZERTY_TYPED})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['slug'], self.product.slug)

    def test_azerty_typed_code_is_saved_as_digits(self):
        r = self.client.patch(f'/api/variants/{self.variant.id}/', {"barcode": AZERTY_TYPED}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.barcode, "2001234500009")

    def test_migration_repairs_stored_codes(self):
        import importlib

        from django.apps import apps

        migration = importlib.import_module("catalog.migrations.0039_codes_barres_azerty")
        ProductVariant.objects.filter(pk=self.variant.pk).update(barcode=AZERTY_TYPED)
        taken = ProductVariant.objects.create(product=self.product, price="2000", stock=1, barcode="2009999999990")
        clash = ProductVariant.objects.create(product=self.product, price="2000", stock=1, barcode='éààçççççççççà')
        migration.repair_azerty_barcodes(apps, None)
        self.variant.refresh_from_db()
        clash.refresh_from_db()
        taken.refresh_from_db()
        self.assertEqual(self.variant.barcode, "2001234500009")
        self.assertEqual(clash.barcode, 'éààçççççççççà')  # le code en chiffres existe déjà : on n'y touche pas
        self.assertEqual(taken.barcode, "2009999999990")

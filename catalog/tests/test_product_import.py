"""Odoo-style product import: preview -> column mapping -> create. One row
= one ProductVariant; consecutive rows with the same product name are
grouped into one Product. Category is required and must already exist;
Fournisseur/Unit are optional and silently left blank if unmatched."""
import io

import openpyxl
from rest_framework.test import APITestCase

from catalog.models import Category, Fournisseur, Product, ProductType, Unit
from catalog.services.import_products import guess_mapping, import_rows
from catalog.tests.factories import make_category, make_vendor, make_vendor_owner


def _csv_bytes(rows):
    import csv
    buf = io.StringIO()
    writer = csv.writer(buf)
    for row in rows:
        writer.writerow(row)
    return buf.getvalue().encode("utf-8-sig")


def _upload(filename, rows):
    from django.core.files.uploadedfile import SimpleUploadedFile
    return SimpleUploadedFile(filename, _csv_bytes(rows), content_type="text/csv")


DEFAULT_HEADERS = ["Nom", "Description", "Catégorie", "Taille", "Couleur", "Prix", "Prix promo", "Stock"]
DEFAULT_MAPPING = {
    "Nom": "name", "Description": "description", "Catégorie": "category",
    "Taille": "size", "Couleur": "color", "Prix": "price", "Prix promo": "promo_price", "Stock": "stock",
}


class GuessMappingTests(APITestCase):
    def test_guesses_common_french_headers(self):
        mapping = guess_mapping(["Nom du produit", "Prix", "Stock", "Catégorie", "Colonne inconnue"])
        self.assertEqual(mapping["Nom du produit"], "name")
        self.assertEqual(mapping["Prix"], "price")
        self.assertEqual(mapping["Stock"], "stock")
        self.assertEqual(mapping["Catégorie"], "category")
        self.assertIsNone(mapping["Colonne inconnue"])

    def test_each_field_only_matched_once(self):
        mapping = guess_mapping(["Prix", "Prix promo", "Prix de vente"])
        matched = [v for v in mapping.values() if v == "price"]
        self.assertEqual(len(matched), 1)


class ImportPreviewApiTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def test_preview_returns_headers_mapping_and_rows(self):
        f = _upload("produits.csv", [DEFAULT_HEADERS, ["T-shirt", "Coton", "Vêtements", "M", "Bleu", "5000", "", "10"]])
        r = self.client.post("/api/products/import_preview/", {"vendor": str(self.vendor.id), "file": f}, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["total_rows"], 1)
        self.assertIn("name", r.data["mapping"].values())
        self.assertEqual(len(r.data["preview_rows"]), 1)

    def test_preview_requires_file(self):
        r = self.client.post("/api/products/import_preview/", {"vendor": str(self.vendor.id)}, format="multipart")
        self.assertEqual(r.status_code, 400, r.content)

    def test_preview_rejects_unsupported_extension(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        f = SimpleUploadedFile("produits.xls", b"junk", content_type="application/vnd.ms-excel")
        r = self.client.post("/api/products/import_preview/", {"vendor": str(self.vendor.id), "file": f}, format="multipart")
        self.assertEqual(r.status_code, 400, r.content)

    def test_preview_rejects_empty_file(self):
        f = _upload("vide.csv", [])
        r = self.client.post("/api/products/import_preview/", {"vendor": str(self.vendor.id), "file": f}, format="multipart")
        self.assertEqual(r.status_code, 400, r.content)

    def test_staff_without_permission_cannot_preview(self):
        from catalog.tests.factories import make_user
        other = make_user()
        self.client.force_authenticate(other)
        f = _upload("produits.csv", [DEFAULT_HEADERS])
        r = self.client.post("/api/products/import_preview/", {"vendor": str(self.vendor.id), "file": f}, format="multipart")
        self.assertEqual(r.status_code, 403, r.content)

    def test_xlsx_file_is_parsed(self):
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(DEFAULT_HEADERS)
        ws.append(["Sac", "Cuir", "Accessoires", "", "", "15000", "", "3"])
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        from django.core.files.uploadedfile import SimpleUploadedFile
        f = SimpleUploadedFile("produits.xlsx", buf.read(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        r = self.client.post("/api/products/import_preview/", {"vendor": str(self.vendor.id), "file": f}, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["total_rows"], 1)


class ImportFileApiTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.category = make_category(name="Vêtements")

    def _import(self, rows, mapping=None, headers=None):
        import json
        f = _upload("produits.csv", [headers or DEFAULT_HEADERS, *rows])
        return self.client.post("/api/products/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": json.dumps(mapping or DEFAULT_MAPPING),
        }, format="multipart")

    def test_import_requires_mapping(self):
        f = _upload("produits.csv", [DEFAULT_HEADERS])
        r = self.client.post("/api/products/import_file/", {"vendor": str(self.vendor.id), "file": f}, format="multipart")
        self.assertEqual(r.status_code, 400, r.content)

    def test_import_rejects_mapping_missing_required_field(self):
        import json
        bad_mapping = {k: v for k, v in DEFAULT_MAPPING.items() if v != "price"}
        f = _upload("produits.csv", [DEFAULT_HEADERS, ["T-shirt", "", "Vêtements", "", "", "5000", "", "0"]])
        r = self.client.post("/api/products/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": json.dumps(bad_mapping),
        }, format="multipart")
        self.assertEqual(r.status_code, 400, r.content)

    def test_single_variant_product_is_created_as_simple(self):
        r = self._import([["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "10"]])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created_products"], 1)
        self.assertEqual(r.data["created_variants"], 1)
        self.assertEqual(r.data["error_count"], 0)
        product = Product.objects.get(vendor=self.vendor, name="T-shirt")
        self.assertEqual(product.product_type, ProductType.SIMPLE)
        self.assertEqual(product.category, self.category)
        self.assertFalse(product.is_active)  # imported as draft
        variant = product.variants.get()
        self.assertEqual(variant.price, 5000)
        self.assertEqual(variant.stock, 10)

    def test_consecutive_rows_same_name_become_one_product_multiple_variants(self):
        r = self._import([
            ["T-shirt", "Coton", "Vêtements", "S", "Bleu", "5000", "", "4"],
            ["T-shirt", "Coton", "Vêtements", "M", "Bleu", "5000", "", "6"],
            ["T-shirt", "Coton", "Vêtements", "L", "Bleu", "5500", "", "2"],
        ])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created_products"], 1)
        self.assertEqual(r.data["created_variants"], 3)
        product = Product.objects.get(vendor=self.vendor, name="T-shirt")
        self.assertEqual(product.product_type, ProductType.VARIABLE)
        self.assertEqual(product.variants.count(), 3)
        sizes = set(product.variants.values_list("size", flat=True))
        self.assertEqual(sizes, {"S", "M", "L"})

    def test_product_name_matching_is_case_and_whitespace_insensitive(self):
        r = self._import([
            ["T-shirt", "Coton", "Vêtements", "S", "", "5000", "", "4"],
            ["  t-shirt  ", "Coton", "Vêtements", "M", "", "5000", "", "4"],
        ])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created_products"], 1)
        self.assertEqual(r.data["created_variants"], 2)

    def test_non_consecutive_same_name_rows_become_two_separate_products(self):
        """Grouping is by CONSECUTIVE rows only — a vendor's file isn't
        silently re-sorted, so the same name separated by another product
        is treated as two distinct listings, not merged."""
        r = self._import([
            ["T-shirt", "Coton", "Vêtements", "S", "", "5000", "", "4"],
            ["Autre Produit", "", "Vêtements", "", "", "1000", "", "1"],
            ["T-shirt", "Coton", "Vêtements", "M", "", "5000", "", "4"],
        ])
        self.assertEqual(r.status_code, 200, r.content)
        # 3 groups total: T-shirt(S), Autre Produit, T-shirt(M) — the second
        # T-shirt row does NOT merge back into the first since a different
        # product came between them.
        self.assertEqual(r.data["created_products"], 3)
        self.assertEqual(Product.objects.filter(vendor=self.vendor, name="T-shirt").count(), 2)

    def test_missing_name_is_rejected_and_reported(self):
        r = self._import([["", "Coton", "Vêtements", "", "", "5000", "", "0"]])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created_products"], 0)
        self.assertEqual(r.data["error_count"], 1)
        self.assertIn("Nom du produit manquant", r.data["errors"][0]["reason"])

    def test_unknown_category_is_rejected_and_reported(self):
        r = self._import([["Sac", "Cuir", "Inconnue", "", "", "15000", "", "3"]])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created_products"], 0)
        self.assertEqual(r.data["error_count"], 1)
        self.assertIn("Catégorie introuvable", r.data["errors"][0]["reason"])
        self.assertFalse(Product.objects.filter(vendor=self.vendor, name="Sac").exists())

    def test_missing_category_is_rejected(self):
        r = self._import([["Sac", "Cuir", "", "", "", "15000", "", "3"]])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["error_count"], 1)
        self.assertIn("Catégorie manquante", r.data["errors"][0]["reason"])

    def test_category_only_required_on_first_row_of_a_group(self):
        """A continuation row (same product, another variant) doesn't need
        to repeat the category — only the group's first row does."""
        r = self._import([
            ["T-shirt", "Coton", "Vêtements", "S", "", "5000", "", "4"],
            ["T-shirt", "", "", "M", "", "5000", "", "4"],
        ])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created_products"], 1)
        self.assertEqual(r.data["created_variants"], 2)
        self.assertEqual(r.data["error_count"], 0)

    def test_missing_price_is_rejected(self):
        r = self._import([["T-shirt", "Coton", "Vêtements", "", "", "", "", "0"]])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["error_count"], 1)
        self.assertIn("Prix manquant", r.data["errors"][0]["reason"])

    def test_invalid_price_is_rejected(self):
        r = self._import([["T-shirt", "Coton", "Vêtements", "", "", "pas-un-prix", "", "0"]])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["error_count"], 1)
        self.assertIn("Prix invalide", r.data["errors"][0]["reason"])

    def test_price_with_french_decimal_comma_and_spaces_parses_correctly(self):
        r = self._import([["T-shirt", "Coton", "Vêtements", "", "", "1 500,50", "", "0"]])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created_products"], 1)
        variant = Product.objects.get(vendor=self.vendor, name="T-shirt").variants.get()
        self.assertEqual(str(variant.price), "1500.50")

    def test_negative_stock_is_rejected(self):
        r = self._import([["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "-3"]])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["error_count"], 1)
        self.assertIn("négatif", r.data["errors"][0]["reason"])

    def test_invalid_stock_is_rejected(self):
        r = self._import([["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "beaucoup"]])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["error_count"], 1)
        self.assertIn("Stock invalide", r.data["errors"][0]["reason"])

    def test_blank_stock_defaults_to_zero(self):
        r = self._import([["T-shirt", "Coton", "Vêtements", "", "", "5000", "", ""]])
        self.assertEqual(r.status_code, 200, r.content)
        variant = Product.objects.get(vendor=self.vendor, name="T-shirt").variants.get()
        self.assertEqual(variant.stock, 0)

    def test_invalid_promo_price_is_rejected(self):
        r = self._import([["T-shirt", "Coton", "Vêtements", "", "", "5000", "pas-un-prix", "0"]])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["error_count"], 1)
        self.assertIn("Prix promo invalide", r.data["errors"][0]["reason"])

    def test_blank_promo_price_stays_null(self):
        r = self._import([["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "0"]])
        self.assertEqual(r.status_code, 200, r.content)
        variant = Product.objects.get(vendor=self.vendor, name="T-shirt").variants.get()
        self.assertIsNone(variant.promo_price)

    def test_bad_row_does_not_block_other_valid_rows_in_same_file(self):
        """Partial success — a typo on one product doesn't sink the whole
        import."""
        r = self._import([
            ["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "10"],
            ["Produit Invalide", "", "Inconnue", "", "", "1000", "", "0"],
            ["Pantalon", "Jean", "Vêtements", "", "", "12000", "", "5"],
        ])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created_products"], 2)
        self.assertEqual(r.data["error_count"], 1)
        self.assertTrue(Product.objects.filter(vendor=self.vendor, name="T-shirt").exists())
        self.assertTrue(Product.objects.filter(vendor=self.vendor, name="Pantalon").exists())
        self.assertFalse(Product.objects.filter(vendor=self.vendor, name="Produit Invalide").exists())

    def test_variant_sku_and_barcode_are_auto_generated_when_left_blank(self):
        r = self._import([["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "10"]])
        self.assertEqual(r.status_code, 200, r.content)
        variant = Product.objects.get(vendor=self.vendor, name="T-shirt").variants.get()
        self.assertIsNotNone(variant.sku)
        self.assertNotEqual(variant.sku, "")
        self.assertIsNotNone(variant.barcode)
        self.assertEqual(len(variant.barcode), 13)

    def test_explicit_sku_in_file_is_respected(self):
        import json
        headers = DEFAULT_HEADERS + ["SKU"]
        mapping = {**DEFAULT_MAPPING, "SKU": "sku"}
        f = _upload("produits.csv", [headers, ["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "10", "MON-SKU-001"]])
        r = self.client.post("/api/products/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": json.dumps(mapping),
        }, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        variant = Product.objects.get(vendor=self.vendor, name="T-shirt").variants.get()
        self.assertEqual(variant.sku, "MON-SKU-001")

    def test_duplicate_explicit_sku_across_two_rows_reports_error_without_losing_the_first(self):
        import json
        headers = DEFAULT_HEADERS + ["SKU"]
        mapping = {**DEFAULT_MAPPING, "SKU": "sku"}
        f = _upload("produits.csv", [
            headers,
            ["T-shirt", "Coton", "Vêtements", "S", "", "5000", "", "10", "DUP-001"],
            ["Pantalon", "Jean", "Vêtements", "", "", "12000", "", "5", "DUP-001"],
        ])
        r = self.client.post("/api/products/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": json.dumps(mapping),
        }, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created_products"], 1)
        self.assertEqual(r.data["error_count"], 1)
        self.assertTrue(Product.objects.filter(vendor=self.vendor, name="T-shirt").exists())
        self.assertFalse(Product.objects.filter(vendor=self.vendor, name="Pantalon").exists())

    def test_fournisseur_is_matched_by_name_when_provided(self):
        import json
        fournisseur = Fournisseur.objects.create(name="Dakar Textiles")
        headers = DEFAULT_HEADERS + ["Fournisseur"]
        mapping = {**DEFAULT_MAPPING, "Fournisseur": "fournisseur"}
        f = _upload("produits.csv", [headers, ["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "0", "Dakar Textiles"]])
        r = self.client.post("/api/products/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": json.dumps(mapping),
        }, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        product = Product.objects.get(vendor=self.vendor, name="T-shirt")
        self.assertEqual(product.fournisseur, fournisseur)

    def test_unknown_fournisseur_name_is_left_blank_not_rejected(self):
        import json
        headers = DEFAULT_HEADERS + ["Fournisseur"]
        mapping = {**DEFAULT_MAPPING, "Fournisseur": "fournisseur"}
        f = _upload("produits.csv", [headers, ["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "0", "Fournisseur Inconnu"]])
        r = self.client.post("/api/products/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": json.dumps(mapping),
        }, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created_products"], 1)
        self.assertEqual(r.data["error_count"], 0)
        product = Product.objects.get(vendor=self.vendor, name="T-shirt")
        self.assertIsNone(product.fournisseur)

    def test_unknown_unit_name_is_left_blank_not_rejected(self):
        import json
        headers = DEFAULT_HEADERS + ["Unité"]
        mapping = {**DEFAULT_MAPPING, "Unité": "unit"}
        f = _upload("produits.csv", [headers, ["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "0", "Inconnue"]])
        r = self.client.post("/api/products/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": json.dumps(mapping),
        }, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        product = Product.objects.get(vendor=self.vendor, name="T-shirt")
        self.assertIsNone(product.unit)

    def test_known_unit_is_matched_by_name(self):
        import json
        unit, _ = Unit.objects.get_or_create(name="Pièce", defaults={"abbreviation": "pc"})
        headers = DEFAULT_HEADERS + ["Unité"]
        mapping = {**DEFAULT_MAPPING, "Unité": "unit"}
        f = _upload("produits.csv", [headers, ["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "0", "Pièce"]])
        r = self.client.post("/api/products/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": json.dumps(mapping),
        }, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        product = Product.objects.get(vendor=self.vendor, name="T-shirt")
        self.assertEqual(product.unit, unit)

    def test_imported_products_are_scoped_to_the_importing_vendor_only(self):
        other_vendor = make_vendor()
        r = self._import([["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "10"]])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertFalse(Product.objects.filter(vendor=other_vendor, name="T-shirt").exists())
        self.assertTrue(Product.objects.filter(vendor=self.vendor, name="T-shirt").exists())

    def test_staff_without_permission_cannot_import(self):
        import json
        from catalog.tests.factories import make_user
        other = make_user()
        self.client.force_authenticate(other)
        f = _upload("produits.csv", [DEFAULT_HEADERS, ["T-shirt", "Coton", "Vêtements", "", "", "5000", "", "10"]])
        r = self.client.post("/api/products/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": json.dumps(DEFAULT_MAPPING),
        }, format="multipart")
        self.assertEqual(r.status_code, 403, r.content)
        self.assertFalse(Product.objects.filter(vendor=self.vendor, name="T-shirt").exists())


class ImportRowsServiceTests(APITestCase):
    """Direct unit tests against import_rows() (bypassing the API layer) for
    extra edge cases around grouping and ProductVariant invariants."""

    def setUp(self):
        self.vendor = make_vendor()
        self.category = make_category(name="Beauté")

    def test_many_variants_single_product_all_get_unique_auto_skus(self):
        headers = DEFAULT_HEADERS
        rows = [
            ["Crème", "Hydratante", "Beauté", "50ml", "", "3000", "", "5"],
            ["Crème", "Hydratante", "Beauté", "100ml", "", "5000", "", "3"],
            ["Crème", "Hydratante", "Beauté", "200ml", "", "8000", "", "1"],
        ]
        summary = import_rows(self.vendor, headers, rows, DEFAULT_MAPPING)
        self.assertEqual(summary["created_products"], 1)
        self.assertEqual(summary["created_variants"], 3)
        product = Product.objects.get(vendor=self.vendor, name="Crème")
        skus = list(product.variants.values_list("sku", flat=True))
        self.assertEqual(len(skus), len(set(skus)))  # all unique
        barcodes = list(product.variants.values_list("barcode", flat=True))
        self.assertEqual(len(barcodes), len(set(barcodes)))  # all unique

    def test_category_apostrophe_matches_typed_or_typographic(self):
        """« Boucles d’oreilles » (apostrophe typographique, comme dans
        l'arbre) doit être trouvée quand le fichier tape l'apostrophe droite."""
        category = Category.objects.get(name="Boucles d’oreilles")
        rows = [["Créoles", "Laiton doré", "Boucles d'oreilles", "", "", "4500", "", "6"]]
        summary = import_rows(self.vendor, DEFAULT_HEADERS, rows, DEFAULT_MAPPING)
        self.assertEqual(summary["created_products"], 1)
        self.assertEqual(Product.objects.get(vendor=self.vendor, name="Créoles").category, category)

    def test_empty_rows_list_creates_nothing(self):
        summary = import_rows(self.vendor, DEFAULT_HEADERS, [], DEFAULT_MAPPING)
        self.assertEqual(summary["created_products"], 0)
        self.assertEqual(summary["created_variants"], 0)
        self.assertEqual(summary["error_count"], 0)

    def test_row_index_in_errors_matches_actual_file_row_number(self):
        """Row 1 is the header, so the first data row is row 2 — errors
        must reference the SAME row number the vendor sees in their
        spreadsheet, not a 0-indexed list position."""
        rows = [
            ["Valide", "", "Beauté", "", "", "1000", "", "0"],
            ["", "", "Beauté", "", "", "1000", "", "0"],  # row 3: missing name
        ]
        summary = import_rows(self.vendor, DEFAULT_HEADERS, rows, DEFAULT_MAPPING)
        self.assertEqual(summary["errors"][0]["row"], 3)

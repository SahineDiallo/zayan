"""Product import with an "Image (URL)" column — the server downloads
each group's image and attaches it as the product's cover photo. A failed
download (dead link, wrong content-type, too large, timeout) downgrades to
a warning rather than rejecting the whole row: the product's name/
category/price/stock are still worth creating without a photo."""
from unittest.mock import Mock, patch

from rest_framework.test import APITestCase

from catalog.models import Product
from catalog.services.import_products import import_rows
from catalog.tests.factories import make_category, make_vendor


HEADERS = ["Nom", "Catégorie", "Prix", "Stock", "Image"]
MAPPING = {"Nom": "name", "Catégorie": "category", "Prix": "price", "Stock": "stock", "Image": "image_url"}


def _fake_image_response(content=b"\xff\xd8\xff fake jpeg bytes", content_type="image/jpeg", status_code=200):
    resp = Mock()
    resp.ok = status_code < 400
    resp.status_code = status_code
    resp.headers = {"Content-Type": content_type}
    resp.iter_content = Mock(return_value=iter([content]))
    resp.close = Mock()
    return resp


class ImportRowsImageTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.category = make_category(name="Vêtements")

    @patch("catalog.services.import_products.requests.get")
    def test_valid_image_url_is_downloaded_and_attached(self, mock_get):
        mock_get.return_value = _fake_image_response()
        rows = [["T-shirt", "Vêtements", "5000", "10", "https://example.com/photo.jpg"]]
        summary = import_rows(self.vendor, HEADERS, rows, MAPPING)

        self.assertEqual(summary["created_products"], 1)
        self.assertEqual(summary["warning_count"], 0)
        product = Product.objects.get(vendor=self.vendor, name="T-shirt")
        self.assertTrue(product.image)
        self.assertNotIn("product-default", product.image.name)

    @patch("catalog.services.import_products.requests.get")
    def test_blank_image_column_creates_product_without_image(self, mock_get):
        rows = [["T-shirt", "Vêtements", "5000", "10", ""]]
        summary = import_rows(self.vendor, HEADERS, rows, MAPPING)
        self.assertEqual(summary["created_products"], 1)
        self.assertEqual(summary["warning_count"], 0)
        mock_get.assert_not_called()

    @patch("catalog.services.import_products.requests.get")
    def test_dead_url_creates_product_with_warning_not_error(self, mock_get):
        import requests
        mock_get.side_effect = requests.ConnectionError("boom")
        rows = [["T-shirt", "Vêtements", "5000", "10", "https://example.com/dead.jpg"]]
        summary = import_rows(self.vendor, HEADERS, rows, MAPPING)

        self.assertEqual(summary["created_products"], 1)
        self.assertEqual(summary["error_count"], 0)
        self.assertEqual(summary["warning_count"], 1)
        self.assertIn("T-shirt", summary["warnings"][0]["reason"])
        product = Product.objects.get(vendor=self.vendor, name="T-shirt")
        self.assertIn("product-default", product.image.name)

    @patch("catalog.services.import_products.requests.get")
    def test_non_image_content_type_is_rejected_as_warning(self, mock_get):
        mock_get.return_value = _fake_image_response(content=b"<html>not an image</html>", content_type="text/html")
        rows = [["T-shirt", "Vêtements", "5000", "10", "https://example.com/not-an-image"]]
        summary = import_rows(self.vendor, HEADERS, rows, MAPPING)

        self.assertEqual(summary["created_products"], 1)
        self.assertEqual(summary["warning_count"], 1)
        self.assertIn("type de fichier", summary["warnings"][0]["reason"])

    @patch("catalog.services.import_products.requests.get")
    def test_http_error_status_is_rejected_as_warning(self, mock_get):
        mock_get.return_value = _fake_image_response(status_code=404)
        rows = [["T-shirt", "Vêtements", "5000", "10", "https://example.com/missing.jpg"]]
        summary = import_rows(self.vendor, HEADERS, rows, MAPPING)

        self.assertEqual(summary["created_products"], 1)
        self.assertEqual(summary["warning_count"], 1)
        self.assertIn("404", summary["warnings"][0]["reason"])

    @patch("catalog.services.import_products.requests.get")
    def test_oversized_image_is_rejected_as_warning(self, mock_get):
        from catalog.services import import_products as import_products_module
        big_chunk = b"x" * (1024 * 1024)
        resp = Mock()
        resp.ok = True
        resp.status_code = 200
        resp.headers = {"Content-Type": "image/jpeg"}
        n_chunks = (import_products_module.MAX_IMAGE_BYTES // len(big_chunk)) + 2
        resp.iter_content = Mock(return_value=iter([big_chunk] * n_chunks))
        resp.close = Mock()
        mock_get.return_value = resp

        rows = [["T-shirt", "Vêtements", "5000", "10", "https://example.com/huge.jpg"]]
        summary = import_rows(self.vendor, HEADERS, rows, MAPPING)

        self.assertEqual(summary["created_products"], 1)
        self.assertEqual(summary["warning_count"], 1)
        self.assertIn("volumineuse", summary["warnings"][0]["reason"])

    @patch("catalog.services.import_products.requests.get")
    def test_non_http_scheme_is_rejected_without_network_call(self, mock_get):
        rows = [["T-shirt", "Vêtements", "5000", "10", "ftp://example.com/photo.jpg"]]
        summary = import_rows(self.vendor, HEADERS, rows, MAPPING)

        self.assertEqual(summary["created_products"], 1)
        self.assertEqual(summary["warning_count"], 1)
        mock_get.assert_not_called()

    @patch("catalog.services.import_products.requests.get")
    def test_image_only_fetched_once_per_product_group_not_per_variant(self, mock_get):
        mock_get.return_value = _fake_image_response()
        rows = [
            ["T-shirt", "Vêtements", "5000", "10", "https://example.com/photo.jpg"],
            ["T-shirt", "Vêtements", "5500", "4", ""],
        ]
        summary = import_rows(self.vendor, HEADERS, rows, MAPPING)
        self.assertEqual(summary["created_products"], 1)
        self.assertEqual(summary["created_variants"], 2)
        mock_get.assert_called_once()

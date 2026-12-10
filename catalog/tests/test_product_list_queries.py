"""La liste des produits ne doit pas faire une requête par produit : son
nombre de requêtes reste le même quand le catalogue grandit."""
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APITestCase

from .factories import make_product, make_vendor


class ProductListQueriesTests(APITestCase):
    def count_queries(self):
        with CaptureQueriesContext(connection) as q:
            r = self.client.get("/api/products/")
        self.assertEqual(r.status_code, 200)
        return len(q.captured_queries)

    def test_query_count_does_not_grow_with_products(self):
        a, b = make_vendor("Boutique A"), make_vendor("Boutique B")
        make_product(a, promo="800")
        make_product(b)
        few = self.count_queries()
        for vendor in (a, b, a, b):
            make_product(vendor, promo="900")
        self.assertEqual(self.count_queries(), few)

    def test_displayed_price_is_the_lowest_active_price(self):
        p = make_product(make_vendor("Boutique C"), price="1000", promo="1500")
        self.assertEqual(p.min_price, 1000)
        v = p.variants.get()
        v.promo_price = 700
        v.save()
        self.assertEqual(p.min_price, 700)


class ApiCompressionTests(APITestCase):
    def test_json_is_compressed_for_browsers_that_accept_it(self):
        vendor = make_vendor("Boutique D")
        for _ in range(3):
            make_product(vendor)
        r = self.client.get("/api/products/", HTTP_ACCEPT_ENCODING="gzip, deflate, br")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.get("Content-Encoding"), "gzip")

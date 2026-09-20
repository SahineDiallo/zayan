"""Vendor.is_active ("Boutique active" toggle in Paramètres) actually hides
the shop and its products from public buyers — it existed on the model and
serializer already but was never enforced anywhere. Also covers Jànq-bi's
wave_only checkout restriction."""
from rest_framework.test import APITestCase

from catalog.tests.factories import make_product, make_vendor
from vendors.models import Vendor


class VendorIsActiveVisibilityTests(APITestCase):
    def test_inactive_vendors_products_hidden_from_public_list(self):
        vendor = make_vendor()
        vendor.is_active = False
        vendor.save(update_fields=["is_active"])
        make_product(vendor)

        r = self.client.get("/api/products/")
        self.assertEqual(r.status_code, 200)
        results = r.data["results"] if isinstance(r.data, dict) else r.data
        self.assertEqual(len(results), 0)

    def test_active_vendors_products_visible_to_public(self):
        vendor = make_vendor()
        make_product(vendor)

        r = self.client.get("/api/products/")
        self.assertEqual(r.status_code, 200)
        results = r.data["results"] if isinstance(r.data, dict) else r.data
        self.assertEqual(len(results), 1)

    def test_inactive_vendor_excluded_from_public_vendor_list(self):
        vendor = make_vendor(name="Boutique fermée")
        vendor.is_active = False
        vendor.save(update_fields=["is_active"])
        active = make_vendor(name="Boutique ouverte")

        r = self.client.get("/api/vendors/")
        self.assertEqual(r.status_code, 200)
        results = r.data["results"] if isinstance(r.data, dict) else r.data
        names = [v["name"] for v in results]
        self.assertNotIn("Boutique fermée", names)
        self.assertIn("Boutique ouverte", names)


class WaveOnlyCheckoutTests(APITestCase):
    def test_jangq_bi_vendor_rejects_cash_on_delivery(self):
        vendor = make_vendor()
        vendor.plan = "DIANKH_BI"
        vendor.save(update_fields=["plan"])
        product = make_product(vendor, price="5000")
        variant = product.variants.first()

        r = self.client.post("/api/orders/", {
            "customer_name": "Client Test", "customer_phone": "770000000",
            "payment_method": "CASH",
            "items": [{"product_id": str(product.id), "variant_id": str(variant.id), "quantity": 1, "price": "5000"}],
        }, format="json")
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("Wave", r.data["error"])

    def test_jangq_bi_vendor_accepts_wave(self):
        vendor = make_vendor()
        vendor.plan = "DIANKH_BI"
        vendor.save(update_fields=["plan"])
        product = make_product(vendor, price="5000")
        variant = product.variants.first()

        r = self.client.post("/api/orders/", {
            "customer_name": "Client Test", "customer_phone": "770000000",
            "payment_method": "WAVE",
            "items": [{"product_id": str(product.id), "variant_id": str(variant.id), "quantity": 1, "price": "5000"}],
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)

    def test_non_wave_only_plan_accepts_cash(self):
        vendor = make_vendor()
        vendor.plan = "DALINCOR"
        vendor.save(update_fields=["plan"])
        product = make_product(vendor, price="5000")
        variant = product.variants.first()

        r = self.client.post("/api/orders/", {
            "customer_name": "Client Test", "customer_phone": "770000000",
            "payment_method": "CASH",
            "items": [{"product_id": str(product.id), "variant_id": str(variant.id), "quantity": 1, "price": "5000"}],
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)

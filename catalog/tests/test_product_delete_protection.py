"""A product/variant that has ever been ordered must never be hard-deletable
— that would silently wipe real sales/financial history (OrderItem rows).
Deleting is blocked (PROTECT); deactivating is the intended alternative.
"""
from rest_framework.test import APITestCase

from catalog.models import OrderStatus, Product, ProductVariant
from .factories import make_order, make_product, make_vendor, make_vendor_owner


class ProductDeleteProtectionTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def test_unsold_product_deletes_normally(self):
        product = make_product(self.vendor, price="1000")
        r = self.client.delete(f"/api/products/{product.slug}/")
        self.assertEqual(r.status_code, 204, r.content)
        self.assertFalse(Product.objects.filter(pk=product.id).exists())

    def test_sold_product_delete_is_blocked(self):
        product = make_product(self.vendor, price="1000")
        order = make_order(vendors_products=[(product, 1)], status=OrderStatus.DELIVERED)
        item = order.items.get()

        r = self.client.delete(f"/api/products/{product.slug}/")
        self.assertEqual(r.status_code, 400, r.content)

        self.assertTrue(Product.objects.filter(pk=product.id).exists())
        item.refresh_from_db()  # the financial record survived, untouched
        self.assertEqual(item.quantity, 1)
        self.assertEqual(item.line_total, product.variants.first().price)

    def test_sold_variant_delete_is_blocked(self):
        product = make_product(self.vendor, price="2000")
        variant = product.variants.first()
        make_order(vendors_products=[(product, 1)], status=OrderStatus.DELIVERED)

        r = self.client.delete(f"/api/variants/{variant.id}/")
        self.assertEqual(r.status_code, 400, r.content)
        self.assertTrue(ProductVariant.objects.filter(pk=variant.id).exists())

    def test_deactivate_still_works_for_sold_product(self):
        """The steered-towards alternative must remain fully available."""
        product = make_product(self.vendor, price="1000")
        make_order(vendors_products=[(product, 1)], status=OrderStatus.DELIVERED)

        r = self.client.patch(f"/api/products/{product.slug}/", {"is_active": False}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        product.refresh_from_db()
        self.assertFalse(product.is_active)


class BulkDeleteProtectionTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def test_mixed_batch_deletes_unsold_skips_sold(self):
        clean = make_product(self.vendor, price="1000", name="Jamais vendu")
        sold = make_product(self.vendor, price="1500", name="Déjà vendu")
        make_order(vendors_products=[(sold, 1)], status=OrderStatus.DELIVERED)

        r = self.client.post("/api/products/bulk/", {
            "action": "delete", "product_ids": [str(clean.id), str(sold.id)],
        }, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["affected"], 1)
        self.assertEqual(r.data["skipped"], ["Déjà vendu"])
        self.assertFalse(Product.objects.filter(pk=clean.id).exists())
        self.assertTrue(Product.objects.filter(pk=sold.id).exists())

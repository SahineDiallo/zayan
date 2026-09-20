"""Product.is_archived — distinct from is_active (drafts): a retired product
is hidden from the shop and the vendor's normal inventory list, but keeps its
order history and can be unarchived. Never a substitute for deletion."""
from rest_framework.test import APITestCase

from catalog.tests.factories import make_product, make_vendor, make_vendor_owner


class ProductArchivingTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def test_archived_product_hidden_from_public_list(self):
        product = make_product(self.vendor)
        product.is_archived = True
        product.save(update_fields=["is_archived"])

        self.client.force_authenticate(None)  # anonymous buyer, not the owning vendor
        r = self.client.get("/api/products/")
        results = r.data["results"] if isinstance(r.data, dict) else r.data
        self.assertEqual(len(results), 0)

    def test_archived_product_still_visible_to_owning_vendor_publicly(self):
        """The public endpoint still lets the owning vendor's own staff see
        their archived product (e.g. viewing their own storefront while
        logged in) — only strangers/anonymous buyers are excluded."""
        product = make_product(self.vendor)
        product.is_archived = True
        product.save(update_fields=["is_archived"])

        r = self.client.get("/api/products/")
        results = r.data["results"] if isinstance(r.data, dict) else r.data
        self.assertEqual(len(results), 1)

    def test_archived_product_hidden_from_vendor_mine_by_default(self):
        active = make_product(self.vendor, name="Actif")
        archived = make_product(self.vendor, name="Archivé")
        archived.is_archived = True
        archived.save(update_fields=["is_archived"])

        r = self.client.get("/api/products/mine/")
        results = r.data["results"] if isinstance(r.data, dict) else r.data
        names = [p["name"] for p in results]
        self.assertIn("Actif", names)
        self.assertNotIn("Archivé", names)

    def test_archived_products_visible_with_query_param(self):
        archived = make_product(self.vendor, name="Archivé")
        archived.is_archived = True
        archived.save(update_fields=["is_archived"])

        r = self.client.get("/api/products/mine/?is_archived=true")
        results = r.data["results"] if isinstance(r.data, dict) else r.data
        names = [p["name"] for p in results]
        self.assertEqual(names, ["Archivé"])

    def test_owner_can_archive_via_patch(self):
        product = make_product(self.vendor)
        r = self.client.patch(f"/api/products/{product.slug}/", {"is_archived": True}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        product.refresh_from_db()
        self.assertTrue(product.is_archived)

    def test_owner_can_unarchive_via_patch(self):
        product = make_product(self.vendor)
        product.is_archived = True
        product.save(update_fields=["is_archived"])
        r = self.client.patch(f"/api/products/{product.slug}/", {"is_archived": False}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        product.refresh_from_db()
        self.assertFalse(product.is_archived)

    def test_bulk_archive_and_unarchive(self):
        a = make_product(self.vendor, name="A")
        b = make_product(self.vendor, name="B")

        r = self.client.post("/api/products/bulk/", {
            "action": "archive", "product_ids": [str(a.id), str(b.id)],
        }, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["affected"], 2)
        a.refresh_from_db(); b.refresh_from_db()
        self.assertTrue(a.is_archived)
        self.assertTrue(b.is_archived)

        r = self.client.post("/api/products/bulk/", {
            "action": "unarchive", "product_ids": [str(a.id)],
        }, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        a.refresh_from_db()
        self.assertFalse(a.is_archived)

    def test_other_vendors_staff_cannot_archive(self):
        other_vendor = make_vendor()
        other_owner = make_vendor_owner(other_vendor)
        product = make_product(self.vendor)
        self.client.force_authenticate(other_owner)
        r = self.client.patch(f"/api/products/{product.slug}/", {"is_archived": True}, format="json")
        self.assertEqual(r.status_code, 403)

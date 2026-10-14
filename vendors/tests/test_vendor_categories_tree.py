"""VendorViewSet.categories_tree — a shop's real category TREE, pruned to
only the branches where this vendor actually has at least one active
product, so a perfume-only shop never sees an unrelated global category
like "Cheveux" in its sidebar filter."""
import uuid

from catalog.models import Category
from catalog.tests.factories import make_product, make_vendor
from rest_framework.test import APITestCase


class VendorCategoriesTreeTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.other_vendor = make_vendor()

        suffix = uuid.uuid4().hex[:6]
        self.parfums = Category.objects.create(name=f"Parfums {suffix}")
        self.parfums_homme = Category.objects.create(name=f"Parfums Homme {suffix}", parent=self.parfums)
        self.parfums_femme = Category.objects.create(name=f"Parfums Femme {suffix}", parent=self.parfums)
        self.cheveux = Category.objects.create(name=f"Cheveux {suffix}")
        self.cheveux_soin = Category.objects.create(name=f"Soin Cheveux {suffix}", parent=self.cheveux)

    def test_only_branches_with_this_vendor_products_are_included(self):
        make_product(self.vendor, category=self.parfums_homme)
        make_product(self.other_vendor, category=self.cheveux_soin)  # another shop entirely

        r = self.client.get(f"/api/vendors/{self.vendor.slug}/categories-tree/")
        self.assertEqual(r.status_code, 200, r.content)
        names = {c["name"] for c in r.data["children"]}
        self.assertEqual(names, {self.parfums.name})

    def test_leaf_match_includes_its_full_ancestor_path(self):
        make_product(self.vendor, category=self.parfums_femme)

        r = self.client.get(f"/api/vendors/{self.vendor.slug}/categories-tree/")
        root = r.data["children"][0]
        self.assertEqual(root["name"], self.parfums.name)
        child_names = {c["name"] for c in root["children"]}
        self.assertEqual(child_names, {self.parfums_femme.name})

    def test_sibling_branch_without_products_is_pruned(self):
        """Parfums Homme has a product, Parfums Femme doesn't — only Homme
        should appear under the shared Parfums root."""
        make_product(self.vendor, category=self.parfums_homme)

        r = self.client.get(f"/api/vendors/{self.vendor.slug}/categories-tree/")
        root = r.data["children"][0]
        child_names = {c["name"] for c in root["children"]}
        self.assertEqual(child_names, {self.parfums_homme.name})

    def test_product_count_reflects_only_this_vendor(self):
        make_product(self.vendor, category=self.parfums_homme)
        make_product(self.vendor, category=self.parfums_homme)
        make_product(self.other_vendor, category=self.parfums_homme)

        r = self.client.get(f"/api/vendors/{self.vendor.slug}/categories-tree/")
        root = r.data["children"][0]
        child = root["children"][0]
        self.assertEqual(child["product_count"], 2)

    def test_inactive_product_does_not_count(self):
        product = make_product(self.vendor, category=self.parfums_homme)
        product.is_active = False
        product.save(update_fields=["is_active"])

        r = self.client.get(f"/api/vendors/{self.vendor.slug}/categories-tree/")
        self.assertEqual(r.data["children"], [])

    def test_vendor_with_no_products_gets_empty_tree(self):
        r = self.client.get(f"/api/vendors/{self.vendor.slug}/categories-tree/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["children"], [])

    def test_endpoint_is_public(self):
        make_product(self.vendor, category=self.parfums_homme)
        r = self.client.get(f"/api/vendors/{self.vendor.slug}/categories-tree/")
        self.assertEqual(r.status_code, 200, r.content)

    def test_unknown_vendor_slug_404s(self):
        r = self.client.get("/api/vendors/does-not-exist/categories-tree/")
        self.assertEqual(r.status_code, 404)

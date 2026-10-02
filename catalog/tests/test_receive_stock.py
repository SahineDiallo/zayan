"""ProductVariantViewSet.receive_stock — scanning an existing product's
barcode again (restocking) adds to its count atomically, instead of a vendor
having to create a duplicate product by hand."""
from rest_framework.test import APITestCase

from catalog.tests.factories import make_product, make_user, make_vendor, make_vendor_owner
from vendors.models import VendorStaff, VendorStaffRole


class ReceiveStockTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.product = make_product(self.vendor, price="5000", stock=10)
        self.variant = self.product.variants.first()

    def test_default_adds_one(self):
        r = self.client.post(f"/api/variants/{self.variant.id}/receive_stock/")
        self.assertEqual(r.status_code, 200, r.content)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 11)
        self.assertEqual(r.data["stock"], 11)

    def test_explicit_quantity(self):
        r = self.client.post(f"/api/variants/{self.variant.id}/receive_stock/", {"quantity": 5})
        self.assertEqual(r.status_code, 200, r.content)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 15)

    def test_zero_or_negative_quantity_rejected(self):
        r = self.client.post(f"/api/variants/{self.variant.id}/receive_stock/", {"quantity": 0})
        self.assertEqual(r.status_code, 400, r.content)
        r2 = self.client.post(f"/api/variants/{self.variant.id}/receive_stock/", {"quantity": -3})
        self.assertEqual(r2.status_code, 400, r2.content)

    def test_non_numeric_quantity_rejected(self):
        r = self.client.post(f"/api/variants/{self.variant.id}/receive_stock/", {"quantity": "abc"})
        self.assertEqual(r.status_code, 400, r.content)

    def test_staff_without_products_permission_cannot_receive_stock(self):
        staff_user = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF, can_manage_products=False)
        self.client.force_authenticate(staff_user)
        r = self.client.post(f"/api/variants/{self.variant.id}/receive_stock/")
        self.assertEqual(r.status_code, 403, r.content)

    def test_other_vendor_cannot_receive_stock(self):
        other_owner = make_vendor_owner(make_vendor())
        self.client.force_authenticate(other_owner)
        r = self.client.post(f"/api/variants/{self.variant.id}/receive_stock/")
        self.assertEqual(r.status_code, 403, r.content)

    def test_two_sequential_calls_both_land(self):
        # Not a true concurrency test (that needs real threads against a live
        # DB connection, which is heavy/flaky to run routinely) — this checks
        # the *effect* an F()-based update guarantees: two increments against
        # the same row, issued back to back, both land instead of the second
        # silently overwriting the first with a stale read.
        self.client.post(f"/api/variants/{self.variant.id}/receive_stock/")
        self.client.post(f"/api/variants/{self.variant.id}/receive_stock/")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 12)

"""The settings 'danger zone': closing a vendor account is a soft, reversible-
by-admin-only action (status=CLOSED + is_active=False) — never a hard delete.
A raw DELETE on the vendor endpoint must be refused outright."""
from rest_framework.test import APITestCase

from catalog.tests.factories import make_user, make_vendor, make_vendor_owner
from vendors.models import Vendor, VendorStaff, VendorStaffRole


class VendorCloseAccountTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def test_owner_can_close_account(self):
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/close/")
        self.assertEqual(r.status_code, 200, r.content)
        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.status, "CLOSED")
        self.assertFalse(self.vendor.is_active)
        self.assertIsNotNone(self.vendor.closed_at)

    def test_non_owner_staff_cannot_close_account(self):
        staff_user = make_user()
        VendorStaff.objects.create(
            vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF, can_manage_settings=True,
        )
        self.client.force_authenticate(staff_user)
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/close/")
        self.assertEqual(r.status_code, 403)
        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.status, "APPROVED")

    def test_closed_vendor_data_is_not_deleted(self):
        self.client.post(f"/api/vendors/{self.vendor.slug}/close/")
        # The row (and everything FK'd to it — products, orders, invoices)
        # still exists; only its visibility/status changed.
        self.assertTrue(Vendor.objects.filter(pk=self.vendor.pk).exists())

    def test_delete_endpoint_is_refused(self):
        r = self.client.delete(f"/api/vendors/{self.vendor.slug}/")
        self.assertEqual(r.status_code, 405)
        self.assertTrue(Vendor.objects.filter(pk=self.vendor.pk).exists())

    def test_closed_shop_is_hidden_from_public_listing(self):
        self.client.post(f"/api/vendors/{self.vendor.slug}/close/")
        self.client.logout()
        r = self.client.get(f"/api/vendors/{self.vendor.slug}/")
        self.assertEqual(r.status_code, 404)

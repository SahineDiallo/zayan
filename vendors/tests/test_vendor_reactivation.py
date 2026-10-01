"""Restoring a self-closed shop: google_auth flags a returning owner of a
CLOSED vendor instead of silently logging them into a dead dashboard, then
request_reactivation/confirm_reactivation verify the vendor's own WhatsApp
number and a one-time code before reopening it."""
from unittest.mock import patch

from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.tests.factories import make_user, make_vendor, make_vendor_owner
from vendors.models import VendorReactivationCode, VendorStaff, VendorStaffRole, VendorStatus


class GoogleAuthClosedVendorTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.vendor.whatsapp_number = "771234567"
        self.vendor.save(update_fields=["whatsapp_number"])
        self.owner = make_vendor_owner(self.vendor, email="owner@example.com")
        self.client.force_authenticate(self.owner)
        self.client.post(f"/api/vendors/{self.vendor.slug}/close/")
        self.client.logout()

    @patch("accounts.views._verify_google_credential")
    def test_returning_owner_of_closed_vendor_is_flagged(self, mock_verify):
        mock_verify.return_value = {
            "email": "owner@example.com", "email_verified": "true",
            "given_name": "Test", "family_name": "Owner",
        }
        r = self.client.post("/api/accounts/google/", {"credential": "fake"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn("closed_vendor", r.data)
        self.assertEqual(r.data["closed_vendor"]["slug"], self.vendor.slug)
        self.assertTrue(r.data["closed_vendor"]["has_whatsapp"])
        self.assertIsNotNone(r.data["closed_vendor"]["closed_at"])

    @patch("accounts.views._verify_google_credential")
    def test_normal_owner_is_not_flagged(self, mock_verify):
        other_vendor = make_vendor()
        other_owner = make_vendor_owner(other_vendor, email="other@example.com")
        mock_verify.return_value = {
            "email": "other@example.com", "email_verified": "true",
            "given_name": "Other", "family_name": "Owner",
        }
        r = self.client.post("/api/accounts/google/", {"credential": "fake"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertNotIn("closed_vendor", r.data)


class RequestReactivationTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.vendor.whatsapp_number = "771234567"
        self.vendor.save(update_fields=["whatsapp_number"])
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.client.post(f"/api/vendors/{self.vendor.slug}/close/")

    @patch("catalog.services.whatsapp.SendmakoService.send_text", return_value=True)
    def test_matching_number_sends_code(self, mock_send):
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/request_reactivation/", {"whatsapp_number": "771234567"})
        self.assertEqual(r.status_code, 200, r.content)
        mock_send.assert_called_once()
        self.assertTrue(VendorReactivationCode.objects.filter(vendor=self.vendor).exists())

    @patch("catalog.services.whatsapp.SendmakoService.send_text", return_value=True)
    def test_number_with_different_formatting_still_matches(self, mock_send):
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/request_reactivation/", {"whatsapp_number": "+221 77 123 45 67"})
        self.assertEqual(r.status_code, 200, r.content)

    def test_mismatched_number_is_rejected(self):
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/request_reactivation/", {"whatsapp_number": "709999999"})
        self.assertEqual(r.status_code, 400, r.content)
        self.assertFalse(VendorReactivationCode.objects.filter(vendor=self.vendor).exists())

    def test_cannot_request_for_an_already_open_shop(self):
        other_vendor = make_vendor(status="APPROVED")
        other_vendor.whatsapp_number = "771234567"
        other_vendor.save(update_fields=["whatsapp_number"])
        other_owner = make_vendor_owner(other_vendor)
        self.client.force_authenticate(other_owner)
        r = self.client.post(f"/api/vendors/{other_vendor.slug}/request_reactivation/", {"whatsapp_number": "771234567"})
        self.assertEqual(r.status_code, 400, r.content)

    def test_non_owner_cannot_request_reactivation(self):
        staff_user = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF, can_manage_settings=True)
        self.client.force_authenticate(staff_user)
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/request_reactivation/", {"whatsapp_number": "771234567"})
        self.assertEqual(r.status_code, 403, r.content)

    def test_no_whatsapp_on_file_is_rejected(self):
        self.vendor.whatsapp_number = ""
        self.vendor.save(update_fields=["whatsapp_number"])
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/request_reactivation/", {"whatsapp_number": "771234567"})
        self.assertEqual(r.status_code, 400, r.content)

    @patch("catalog.services.whatsapp.SendmakoService.send_text", return_value=False)
    def test_whatsapp_send_failure_is_surfaced(self, mock_send):
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/request_reactivation/", {"whatsapp_number": "771234567"})
        self.assertEqual(r.status_code, 400, r.content)


class ConfirmReactivationTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.vendor.whatsapp_number = "771234567"
        self.vendor.save(update_fields=["whatsapp_number"])
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.client.post(f"/api/vendors/{self.vendor.slug}/close/")
        with patch("catalog.services.whatsapp.SendmakoService.send_text", return_value=True):
            self.client.post(f"/api/vendors/{self.vendor.slug}/request_reactivation/", {"whatsapp_number": "771234567"})
        self.code = VendorReactivationCode.objects.get(vendor=self.vendor).code

    def test_correct_code_reactivates_shop(self):
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/confirm_reactivation/", {"code": self.code})
        self.assertEqual(r.status_code, 200, r.content)
        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.status, VendorStatus.APPROVED)
        self.assertTrue(self.vendor.is_active)
        self.assertIsNone(self.vendor.closed_at)
        self.assertFalse(VendorReactivationCode.objects.filter(vendor=self.vendor).exists())

    def test_incorrect_code_is_rejected_and_shop_stays_closed(self):
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/confirm_reactivation/", {"code": "000000"})
        self.assertEqual(r.status_code, 400, r.content)
        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.status, VendorStatus.CLOSED)

    def test_expired_code_is_rejected(self):
        record = VendorReactivationCode.objects.get(vendor=self.vendor)
        record.expires_at = timezone.now() - timezone.timedelta(minutes=1)
        record.save(update_fields=["expires_at"])
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/confirm_reactivation/", {"code": self.code})
        self.assertEqual(r.status_code, 400, r.content)

    def test_too_many_attempts_invalidates_code(self):
        for _ in range(5):
            self.client.post(f"/api/vendors/{self.vendor.slug}/confirm_reactivation/", {"code": "000000"})
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/confirm_reactivation/", {"code": self.code})
        self.assertEqual(r.status_code, 400, r.content)

    def test_without_requesting_a_code_first_is_rejected(self):
        VendorReactivationCode.objects.filter(vendor=self.vendor).delete()
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/confirm_reactivation/", {"code": self.code})
        self.assertEqual(r.status_code, 400, r.content)

    def test_non_owner_cannot_confirm(self):
        staff_user = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF, can_manage_settings=True)
        self.client.force_authenticate(staff_user)
        r = self.client.post(f"/api/vendors/{self.vendor.slug}/confirm_reactivation/", {"code": self.code})
        self.assertEqual(r.status_code, 403, r.content)

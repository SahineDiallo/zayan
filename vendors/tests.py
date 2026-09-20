from decimal import Decimal

from rest_framework.test import APITestCase

from catalog.tests.factories import make_user, make_vendor, make_vendor_owner
from vendors.models import VendorStaff, VendorStaffRole


class VendorStaffUpdateTests(APITestCase):
    """PATCH /vendors/staff/{id}/ — the owner's own row can't have its
    permission booleans touched (the owner always has full access, so
    toggling them is meaningless), but monthly_salary isn't a permission
    and must stay editable on the owner's row too — a solo vendor is always
    OWNER and still needs to set their own salary from the Salaires tab."""

    def setUp(self):
        self.vendor = make_vendor()
        self.owner_user = make_vendor_owner(self.vendor)
        self.owner_staff = VendorStaff.objects.get(vendor=self.vendor, user=self.owner_user)
        self.client.force_authenticate(self.owner_user)

    def test_owner_can_set_own_monthly_salary(self):
        r = self.client.patch(
            f"/api/vendors/staff/{self.owner_staff.id}/", {"monthly_salary": "150000"}, format="json"
        )
        self.assertEqual(r.status_code, 200, r.content)
        self.owner_staff.refresh_from_db()
        self.assertEqual(self.owner_staff.monthly_salary, Decimal("150000"))

    def test_owner_permission_flags_on_own_row_are_rejected(self):
        r = self.client.patch(
            f"/api/vendors/staff/{self.owner_staff.id}/", {"can_manage_expenses": False}, format="json"
        )
        self.assertEqual(r.status_code, 403)

    def test_mixing_salary_and_permission_field_on_owner_row_is_rejected(self):
        r = self.client.patch(
            f"/api/vendors/staff/{self.owner_staff.id}/",
            {"monthly_salary": "150000", "can_manage_expenses": False}, format="json",
        )
        self.assertEqual(r.status_code, 403)
        self.owner_staff.refresh_from_db()
        self.assertIsNone(self.owner_staff.monthly_salary)

    def test_owner_can_still_set_staff_monthly_salary(self):
        staff_user = make_user()
        staff = VendorStaff.objects.create(vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF)
        r = self.client.patch(f"/api/vendors/staff/{staff.id}/", {"monthly_salary": "80000"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        staff.refresh_from_db()
        self.assertEqual(staff.monthly_salary, Decimal("80000"))

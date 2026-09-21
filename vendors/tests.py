from decimal import Decimal

from rest_framework.test import APITestCase

from catalog.tests.factories import make_order, make_product, make_user, make_vendor, make_vendor_owner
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


class AdminOrdersAnalyticsTests(APITestCase):
    """GET /api/admin/analytics/orders/ — only orders combining products from
    2+ different vendors. A single-vendor order is already fully visible
    from that vendor's own dashboard, so it's excluded here — this page is
    only for what's actually Zayan's own concern. Detail is served by the
    existing order-detail endpoint."""

    def setUp(self):
        self.staff_user = make_user(is_staff=True)
        self.client.force_authenticate(self.staff_user)

    def test_non_admin_cannot_access(self):
        self.client.force_authenticate(make_user())
        r = self.client.get("/api/admin/analytics/orders/")
        self.assertEqual(r.status_code, 403)

    def test_single_vendor_orders_are_excluded(self):
        vendor_a = make_vendor(name="Boutique A")
        vendor_b = make_vendor(name="Boutique B")
        make_order(vendors_products=[(make_product(vendor_a), 1)])
        make_order(vendors_products=[(make_product(vendor_b), 1)])

        r = self.client.get("/api/admin/analytics/orders/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["total"], 0)

    def test_multi_vendor_order_is_included(self):
        vendor_a = make_vendor(name="Boutique A")
        vendor_b = make_vendor(name="Boutique B")
        make_order(vendors_products=[(make_product(vendor_a), 1), (make_product(vendor_b), 1)])
        # a single-vendor order in the mix should still be excluded
        make_order(vendors_products=[(make_product(vendor_a), 1)])

        r = self.client.get("/api/admin/analytics/orders/")
        self.assertEqual(r.data["total"], 1)
        self.assertEqual(sorted(r.data["results"][0]["vendors"]), ["Boutique A", "Boutique B"])

    def test_filters_by_status(self):
        from catalog.models import OrderStatus
        vendor_a = make_vendor(name="Boutique A")
        vendor_b = make_vendor(name="Boutique B")
        make_order(
            vendors_products=[(make_product(vendor_a), 1), (make_product(vendor_b), 1)],
            status=OrderStatus.DELIVERED,
        )
        make_order(
            vendors_products=[(make_product(vendor_a), 1), (make_product(vendor_b), 1)],
            status=OrderStatus.CONFIRMED,
        )

        r = self.client.get("/api/admin/analytics/orders/?status=DELIVERED")
        self.assertEqual(r.data["total"], 1)
        self.assertEqual(r.data["results"][0]["status"], "DELIVERED")

    def test_filters_by_vendor_among_multi_vendor_orders(self):
        vendor_a = make_vendor(name="Boutique A")
        vendor_b = make_vendor(name="Boutique B")
        vendor_c = make_vendor(name="Boutique C")
        make_order(vendors_products=[(make_product(vendor_a), 1), (make_product(vendor_b), 1)])
        make_order(vendors_products=[(make_product(vendor_b), 1), (make_product(vendor_c), 1)])

        r = self.client.get(f"/api/admin/analytics/orders/?vendor={vendor_a.id}")
        self.assertEqual(r.data["total"], 1)
        self.assertEqual(sorted(r.data["results"][0]["vendors"]), ["Boutique A", "Boutique B"])


class AdminVendorsAnalyticsTests(APITestCase):
    """GET /api/admin/analytics/vendors/ + toggle-active."""

    def setUp(self):
        self.staff_user = make_user(is_staff=True)
        self.client.force_authenticate(self.staff_user)

    def test_non_admin_cannot_access(self):
        self.client.force_authenticate(make_user())
        r = self.client.get("/api/admin/analytics/vendors/")
        self.assertEqual(r.status_code, 403)

    def test_lists_vendors_with_plan_and_status(self):
        make_vendor(name="Boutique A")
        make_vendor(name="Boutique B")

        r = self.client.get("/api/admin/analytics/vendors/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["total"], 2)
        self.assertIn("plan_name", r.data["results"][0])

    def test_filters_by_plan(self):
        a = make_vendor(name="A")
        a.plan = "DIANKH_BI"
        a.save(update_fields=["plan"])
        make_vendor(name="B")

        r = self.client.get("/api/admin/analytics/vendors/?plan=DIANKH_BI")
        self.assertEqual(r.data["total"], 1)
        self.assertEqual(r.data["results"][0]["name"], "A")

    def test_toggle_active_flips_the_flag(self):
        vendor = make_vendor()
        self.assertTrue(vendor.is_active)

        r = self.client.post(f"/api/admin/analytics/vendors/{vendor.id}/toggle-active/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertFalse(r.data["is_active"])
        vendor.refresh_from_db()
        self.assertFalse(vendor.is_active)

        r = self.client.post(f"/api/admin/analytics/vendors/{vendor.id}/toggle-active/")
        self.assertTrue(r.data["is_active"])

    def test_non_admin_cannot_toggle(self):
        vendor = make_vendor()
        self.client.force_authenticate(make_user())
        r = self.client.post(f"/api/admin/analytics/vendors/{vendor.id}/toggle-active/")
        self.assertEqual(r.status_code, 403)

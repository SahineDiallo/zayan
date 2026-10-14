"""A PAST_DUE vendor is now locked out of their own dashboard entirely
(not just hidden from the storefront) — their own staff lose read AND
write access everywhere except the subscription/payment endpoints needed
to reactivate; admins and a stranger's anonymous storefront browsing are
unaffected."""
from rest_framework.test import APITestCase

from catalog.tests.factories import make_category, make_product, make_user, make_vendor, make_vendor_owner
from vendors.access import has_vendor_access, is_dashboard_locked, my_vendor_ids, permitted_vendor_ids
from vendors.models import VendorStaff, VendorStaffRole
from vendors.plans import SubscriptionStatus, VendorPlan


def _lock(vendor):
    vendor.subscription_status = SubscriptionStatus.PAST_DUE
    vendor.save(update_fields=["subscription_status"])


class IsDashboardLockedTests(APITestCase):
    def test_active_vendor_is_not_locked(self):
        vendor = make_vendor()
        self.assertFalse(is_dashboard_locked(vendor))

    def test_trialing_vendor_is_not_locked(self):
        vendor = make_vendor()
        vendor.subscription_status = SubscriptionStatus.TRIALING
        vendor.save(update_fields=["subscription_status"])
        self.assertFalse(is_dashboard_locked(vendor))

    def test_past_due_vendor_is_locked(self):
        vendor = make_vendor()
        _lock(vendor)
        self.assertTrue(is_dashboard_locked(vendor))

    def test_none_vendor_is_not_locked(self):
        self.assertFalse(is_dashboard_locked(None))

    def test_diankh_bi_vendor_can_be_forced_past_due_and_is_still_locked(self):
        """check_subscriptions.py never sets this in practice, but
        is_dashboard_locked itself has no plan carve-out — it only cares
        about subscription_status, so a manual/future override still
        locks correctly rather than silently no-op'ing for this plan."""
        vendor = make_vendor()
        vendor.plan = VendorPlan.DIANKH_BI
        vendor.subscription_status = SubscriptionStatus.PAST_DUE
        vendor.save(update_fields=["plan", "subscription_status"])
        self.assertTrue(is_dashboard_locked(vendor))


class HasVendorAccessLockTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.admin = make_user(is_staff=True)

    def test_owner_has_access_while_active(self):
        self.assertTrue(has_vendor_access(self.owner, self.vendor, "can_manage_products"))

    def test_owner_loses_access_once_past_due(self):
        _lock(self.vendor)
        self.assertFalse(has_vendor_access(self.owner, self.vendor, "can_manage_products"))

    def test_staff_with_flag_loses_access_once_past_due(self):
        staff_user = make_user()
        VendorStaff.objects.create(
            vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF, can_manage_products=True,
        )
        _lock(self.vendor)
        self.assertFalse(has_vendor_access(staff_user, self.vendor, "can_manage_products"))

    def test_admin_keeps_access_once_past_due(self):
        _lock(self.vendor)
        self.assertTrue(has_vendor_access(self.admin, self.vendor, "can_manage_products"))

    def test_access_is_restored_after_unlock(self):
        _lock(self.vendor)
        self.assertFalse(has_vendor_access(self.owner, self.vendor, "can_manage_products"))
        self.vendor.subscription_status = SubscriptionStatus.ACTIVE
        self.vendor.save(update_fields=["subscription_status"])
        self.assertTrue(has_vendor_access(self.owner, self.vendor, "can_manage_products"))


class MyVendorIdsAndPermittedVendorIdsTests(APITestCase):
    def setUp(self):
        self.locked_vendor = make_vendor(name="Locked")
        self.active_vendor = make_vendor(name="Active")
        self.owner = make_vendor_owner(self.locked_vendor)
        VendorStaff.objects.create(
            vendor=self.active_vendor, user=self.owner, role=VendorStaffRole.OWNER,
            can_manage_products=True, can_manage_orders=True,
        )
        _lock(self.locked_vendor)

    def test_my_vendor_ids_excludes_locked_vendor(self):
        ids = set(my_vendor_ids(self.owner))
        self.assertEqual(ids, {self.active_vendor.id})

    def test_permitted_vendor_ids_excludes_locked_vendor(self):
        ids = set(permitted_vendor_ids(self.owner, "can_manage_products"))
        self.assertEqual(ids, {self.active_vendor.id})

    def test_admin_sees_every_vendor_including_locked(self):
        admin = make_user(is_staff=True)
        ids = set(my_vendor_ids(admin))
        self.assertIn(self.locked_vendor.id, ids)
        self.assertIn(self.active_vendor.id, ids)

    def test_unauthenticated_sees_nothing(self):
        from django.contrib.auth.models import AnonymousUser
        ids = set(my_vendor_ids(AnonymousUser()))
        self.assertEqual(ids, set())


class DashboardApiLockTests(APITestCase):
    """End-to-end: the actual dashboard endpoints a vendor hits, before and
    after their subscription lapses."""

    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.category = make_category()
        self.product = make_product(self.vendor, category=self.category)
        self.client.force_authenticate(self.owner)

    def test_product_list_mine_sees_own_product_while_active(self):
        r = self.client.get("/api/products/mine/")
        self.assertEqual(r.status_code, 200, r.content)
        names = [p["name"] for p in r.data.get("results", r.data)]
        self.assertIn(self.product.name, names)

    def test_product_list_mine_is_empty_once_locked(self):
        _lock(self.vendor)
        r = self.client.get("/api/products/mine/")
        self.assertEqual(r.status_code, 200, r.content)
        names = [p["name"] for p in r.data.get("results", r.data)]
        self.assertNotIn(self.product.name, names)

    def test_cannot_create_product_once_locked(self):
        _lock(self.vendor)
        r = self.client.post("/api/products/", {
            "name": "Interdit", "vendor": str(self.vendor.id), "category": str(self.category.id),
            "product_type": "SIMPLE",
        }, format="json")
        self.assertIn(r.status_code, (400, 403))

    def test_vendor_own_detail_hidden_from_own_staff_once_locked(self):
        """VendorViewSet.get_queryset: the vendor can normally always see
        their own shop (even pending/suspended/deactivated) — PAST_DUE is
        the one state that now also hides it from them specifically. DRF
        surfaces this as 403 (IsVendorStaffOrReadOnly's object-permission
        check), not 404, since the object is still resolvable by slug —
        only access to it is denied."""
        r = self.client.get(f"/api/vendors/{self.vendor.slug}/")
        self.assertEqual(r.status_code, 200, r.content)
        _lock(self.vendor)
        r2 = self.client.get(f"/api/vendors/{self.vendor.slug}/")
        self.assertEqual(r2.status_code, 403, r2.content)

    def test_vendors_mine_still_reachable_once_locked(self):
        """The one deliberate exemption — the dashboard shell needs this to
        read subscription_status and render the reactivation paywall."""
        _lock(self.vendor)
        r = self.client.get("/api/vendors/mine/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(len(r.data), 1)
        self.assertEqual(r.data[0]["subscription_status"], SubscriptionStatus.PAST_DUE)

    def test_subscription_state_still_reachable_once_locked(self):
        _lock(self.vendor)
        r = self.client.get("/api/subscription/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["subscription_status"], SubscriptionStatus.PAST_DUE)

    def test_public_storefront_read_of_locked_vendor_product_is_untouched(self):
        """A stranger's anonymous storefront browsing was already hiding
        PAST_DUE shops before this change — confirm that's still true and
        wasn't altered by the dashboard-lock edits."""
        _lock(self.vendor)
        self.client.logout()
        r = self.client.get("/api/products/")
        names = [p["name"] for p in r.data.get("results", r.data)]
        self.assertNotIn(self.product.name, names)

    def test_admin_can_still_read_locked_vendors_product_list(self):
        _lock(self.vendor)
        admin = make_user(is_staff=True)
        self.client.force_authenticate(admin)
        r = self.client.get(f"/api/vendors/{self.vendor.slug}/")
        self.assertEqual(r.status_code, 200, r.content)

    def test_staff_member_without_owner_role_also_locked_out(self):
        staff_user = make_user()
        VendorStaff.objects.create(
            vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF, can_manage_products=True,
        )
        _lock(self.vendor)
        self.client.force_authenticate(staff_user)
        r = self.client.get("/api/products/mine/")
        self.assertEqual(r.status_code, 200, r.content)
        names = [p["name"] for p in r.data.get("results", r.data)]
        self.assertNotIn(self.product.name, names)

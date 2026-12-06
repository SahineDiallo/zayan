"""C2, tâche 3 : les employés en trop sont suspendus au changement d'offre,
jamais supprimés ; la propriétaire peut échanger qui garde l'accès."""
from datetime import timedelta
from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.services.whatsapp import whatsapp_service
from catalog.tests.factories import make_category, make_user, make_vendor, make_vendor_owner
from vendors.models import SubscriptionPayment, VendorStaff, VendorStaffRole
from vendors.plans import FREE_PLAN, SubscriptionStatus, VendorPlan
from vendors.services.subscription import apply_subscription_result

CHECK_WHATSAPP = "vendors.management.commands.check_subscriptions.whatsapp_service"


class StaffSuspensionTests(APITestCase):
    def setUp(self):
        self.now = timezone.now()

    def shop(self, plan, **fields):
        vendor = make_vendor(plan=plan)
        vendor.whatsapp_number = "771234567"
        for key, value in fields.items():
            setattr(vendor, key, value)
        vendor.save()
        self.owner = make_vendor_owner(vendor)
        return vendor

    def employee(self, vendor, suspended=False):
        row = VendorStaff.objects.create(
            vendor=vendor, user=make_user(), role=VendorStaffRole.STAFF, can_manage_products=True,
            suspended_at=self.now if suspended else None,
        )
        return row

    def run_check(self):
        with patch(CHECK_WHATSAPP) as whatsapp:
            call_command("check_subscriptions", stdout=StringIO())
        return whatsapp

    @staticmethod
    def suspended(vendor):
        return VendorStaff.objects.filter(vendor=vendor, suspended_at__isnull=False).count()

    # Changement d'offre
    def test_trial_end_suspends_every_employee(self):
        vendor = self.shop(VendorPlan.DALINCOR, subscription_status=SubscriptionStatus.TRIALING,
                           trial_ends_at=self.now - timedelta(days=1))
        for _ in range(3):
            self.employee(vendor)
        whatsapp = self.run_check()
        vendor.refresh_from_db()
        self.assertEqual(vendor.plan, FREE_PLAN)
        self.assertEqual(self.suspended(vendor), 3)
        owner_row = VendorStaff.objects.get(vendor=vendor, role=VendorStaffRole.OWNER)
        self.assertIsNone(owner_row.suspended_at)
        call = whatsapp.notify_moved_to_free_plan.call_args
        self.assertEqual(call.kwargs.get("suspended"), 3)

    def test_free_plan_message_names_suspended_employees(self):
        vendor = self.shop(FREE_PLAN)
        with patch.object(whatsapp_service, "_send", return_value=True) as send:
            whatsapp_service.notify_moved_to_free_plan(vendor, "https://x", reason="trial", suspended=3)
            whatsapp_service.notify_moved_to_free_plan(vendor, "https://x", reason="trial", suspended=1)
            whatsapp_service.notify_moved_to_free_plan(vendor, "https://x", reason="trial")
        three, one, none = (c.args[1] for c in send.call_args_list)
        self.assertIn("3 employés sont suspendus", three)
        self.assertIn("1 employé est suspendu", one)
        self.assertNotIn("suspendu", none)

    def test_paid_upgrade_reactivates_suspended(self):
        vendor = self.shop(VendorPlan.LINGUERE, subscription_status=SubscriptionStatus.ACTIVE,
                           paid_until=self.now + timedelta(days=5), pending_plan=VendorPlan.DALINCOR)
        self.employee(vendor)
        waiting = self.employee(vendor, suspended=True)
        payment = SubscriptionPayment.objects.create(
            vendor=vendor, plan=VendorPlan.DALINCOR, billing_period="MONTH", amount=12500)
        apply_subscription_result(payment, {"payment_status": "succeeded"}, source="test")
        waiting.refresh_from_db()
        self.assertIsNone(waiting.suspended_at)

    def test_daily_pass_never_reactivates(self):
        vendor = self.shop(VendorPlan.DALINCOR, subscription_status=SubscriptionStatus.ACTIVE,
                           paid_until=self.now + timedelta(days=20))
        self.employee(vendor)
        self.employee(vendor, suspended=True)
        self.run_check()
        self.assertEqual(self.suspended(vendor), 1)

    def test_daily_pass_suspends_inherited_employees_on_free_plan(self):
        vendor = self.shop(FREE_PLAN, subscription_status=SubscriptionStatus.ACTIVE, commission_rate=5)
        self.employee(vendor)
        self.employee(vendor)
        self.run_check()
        self.assertEqual(self.suspended(vendor), 2)

    # Échange par la propriétaire
    def test_owner_swaps_who_keeps_access(self):
        vendor = self.shop(VendorPlan.LINGUERE)
        active = self.employee(vendor)
        waiting = self.employee(vendor, suspended=True)
        self.client.force_authenticate(self.owner)
        r = self.client.post(f"/api/vendors/staff/{active.id}/suspend/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIsNotNone(r.json()["suspended_at"])
        r = self.client.post(f"/api/vendors/staff/{waiting.id}/reactivate/")
        self.assertEqual(r.status_code, 200, r.content)
        waiting.refresh_from_db()
        self.assertIsNone(waiting.suspended_at)

    def test_reactivate_without_free_seat_is_refused(self):
        vendor = self.shop(VendorPlan.LINGUERE)
        self.employee(vendor)
        waiting = self.employee(vendor, suspended=True)
        self.client.force_authenticate(self.owner)
        r = self.client.post(f"/api/vendors/staff/{waiting.id}/reactivate/")
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual(r.json()["code"], "plan_limit")
        self.assertEqual(r.json()["key"], "staff_seats")

    def test_employee_cannot_suspend(self):
        vendor = self.shop(VendorPlan.DALINCOR)
        member = self.employee(vendor)
        other = self.employee(vendor)
        self.client.force_authenticate(member.user)
        r = self.client.post(f"/api/vendors/staff/{other.id}/suspend/")
        self.assertEqual(r.status_code, 403, r.content)
        other.refresh_from_db()
        self.assertIsNone(other.suspended_at)

    # Accès d'un employé suspendu
    def test_suspended_employee_is_locked_out(self):
        vendor = self.shop(VendorPlan.LINGUERE, name="Awa Beauté")
        member = self.employee(vendor, suspended=True)
        self.client.force_authenticate(member.user)
        r = self.client.get("/api/vendors/mine/")
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual(r.json(), {
            "code": "staff_suspended",
            "detail": "Votre accès à Awa Beauté est suspendu : son offre ne compte plus assez de places. "
                      "Voyez avec la propriétaire.",
        })
        payload = {"vendor": str(vendor.id), "name": "Savon", "description": "Savon noir",
                   "category_pkId": str(make_category().id)}
        self.assertEqual(self.client.post("/api/products/", payload, format="json").status_code, 403)
        # Ni l'abonnement de la boutique (offre, paiements, commission).
        self.assertEqual(self.client.get("/api/subscription/").status_code, 404)

    def test_suspended_employees_free_their_seat_for_invites(self):
        vendor = self.shop(VendorPlan.LINGUERE)
        self.employee(vendor, suspended=True)
        self.client.force_authenticate(self.owner)
        r = self.client.post("/api/vendors/staff/", {
            "vendor": str(vendor.id), "phone": "770001122", "first_name": "Awa", "last_name": "Ba",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)

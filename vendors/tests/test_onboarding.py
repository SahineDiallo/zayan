"""Premiers pas des nouvelles boutiques (spec D2 §4)."""
import importlib

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from catalog.tests.factories import make_product, make_user, make_vendor, make_vendor_owner
from storefront.document import create_starter_site
from storefront.models import StorefrontPage
from vendors.models import Vendor, VendorDeliveryZone, VendorOnboarding, VendorStaff, VendorStaffRole

User = get_user_model()
ONBOARDING = "/api/vendors/onboarding/"
SHARED = "/api/vendors/onboarding/shared/"
PUBLISH = "/api/storefront/publish/"


class OnboardingTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        VendorOnboarding.objects.create(vendor=self.vendor)
        create_starter_site(self.vendor)
        self.owner = make_vendor_owner(self.vendor)
        self.client = APIClient()
        self.client.force_authenticate(self.owner)

    def state(self):
        r = self.client.get(ONBOARDING, {"vendor": str(self.vendor.id)})
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()

    def done(self):
        return {step["key"] for step in self.state()["steps"] if step["done"]}

    def finish_everything(self):
        Vendor.objects.filter(pk=self.vendor.pk).update(logo="vendors/logos/logo.png")
        make_product(self.vendor)
        VendorDeliveryZone.objects.create(vendor=self.vendor, zone_name="Dakar", fee=1000)
        StorefrontPage.objects.filter(vendor=self.vendor).update(published_by=self.owner)
        VendorOnboarding.objects.filter(vendor=self.vendor).update(shared_at=timezone.now())

    def test_nouvelle_boutique_zero_sur_cinq(self):
        state = self.state()
        self.assertEqual([step["key"] for step in state["steps"]], ["logo", "product", "delivery", "site", "share"])
        self.assertEqual((state["done"], state["total"]), (0, 5))
        self.assertTrue(state["visible"])
        self.assertFalse(state["collapsed"])
        self.assertFalse(state["just_completed"])

    def test_etapes_cochees_par_les_donnees(self):
        Vendor.objects.filter(pk=self.vendor.pk).update(logo="vendors/logos/logo.png")
        make_product(self.vendor)
        VendorDeliveryZone.objects.create(vendor=self.vendor, zone_name="Dakar", fee=1000)
        self.assertEqual(self.done(), {"logo", "product", "delivery"})

    def test_site_coche_par_publication_du_marchand(self):
        self.assertNotIn("site", self.done())
        page = StorefrontPage.objects.get(vendor=self.vendor)
        r = self.client.post(PUBLISH, {"vendor": str(self.vendor.id), "version": page.draft_version}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn("site", self.done())

    def test_partage_une_seule_fois(self):
        body = {"vendor": str(self.vendor.id)}
        self.assertEqual(self.client.post(SHARED, body, format="json").status_code, 200)
        first = VendorOnboarding.objects.get(vendor=self.vendor).shared_at
        self.assertIsNotNone(first)
        self.client.post(SHARED, body, format="json")
        self.assertEqual(VendorOnboarding.objects.get(vendor=self.vendor).shared_at, first)
        self.assertIn("share", self.done())

    def test_replier(self):
        r = self.client.patch(ONBOARDING, {"vendor": str(self.vendor.id), "collapsed": True}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(self.state()["collapsed"])

    def test_just_completed_une_seule_fois(self):
        self.finish_everything()
        first = self.state()
        self.assertTrue(first["visible"])
        self.assertTrue(first["just_completed"])
        self.assertEqual(first["done"], 5)
        second = self.state()
        self.assertFalse(second["visible"])
        self.assertFalse(second["just_completed"])

    def test_employe_ne_voit_pas(self):
        employee = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=employee, role=VendorStaffRole.STAFF)
        self.client.force_authenticate(employee)
        self.assertFalse(self.state()["visible"])
        body = {"vendor": str(self.vendor.id), "collapsed": True}
        self.assertEqual(self.client.patch(ONBOARDING, body, format="json").status_code, 403)
        self.assertEqual(self.client.post(SHARED, body, format="json").status_code, 403)

    def test_autre_boutique_403(self):
        self.client.force_authenticate(make_vendor_owner(make_vendor()))
        self.assertEqual(self.client.get(ONBOARDING, {"vendor": str(self.vendor.id)}).status_code, 403)

    def test_boutique_sans_premiers_pas_invisible(self):
        VendorOnboarding.objects.filter(vendor=self.vendor).delete()
        self.assertFalse(self.state()["visible"])

    def test_boutiques_existantes_terminees(self):
        older = make_vendor()
        migration = importlib.import_module("vendors.migrations.0030_premiers_pas")
        migration.mark_existing_vendors_done(django_apps, None)
        self.assertIsNotNone(VendorOnboarding.objects.get(vendor=older).completed_at)
        self.assertIsNone(VendorOnboarding.objects.get(vendor=self.vendor).completed_at)

    def test_creation_cree_premiers_pas(self):
        user = User.objects.create_user(username="awa", email="awa@exemple.sn", password="x")
        self.client.force_authenticate(user)
        r = self.client.post("/api/vendors/", {
            "name": "Awa Beauté", "sells": ["soins"], "theme": "KARITE",
            "wave_number": "770000001", "whatsapp_number": "770000002",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        onboarding = VendorOnboarding.objects.get(vendor__name="Awa Beauté")
        self.assertIsNone(onboarding.completed_at)

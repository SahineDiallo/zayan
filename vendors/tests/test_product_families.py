"""Familles de produits d'une boutique (Paramètres > Catégories de vos produits).

Seules les familles (catégories racines) sont acceptées ; une liste vide
veut dire « toutes ». À l'inscription, elles sont précochées d'après ce que
la boutique vend (Vendor.sells).
"""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from catalog.models import Category
from catalog.tests.factories import make_vendor, make_vendor_owner
from vendors.models import Vendor, VendorStaff, VendorStaffRole

User = get_user_model()


def family(name):
    return Category.objects.get(name=name, parent__isnull=True)


class ProductFamiliesSettingsTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client = APIClient()
        self.client.force_authenticate(self.owner)
        self.url = f"/api/vendors/{self.vendor.slug}/"

    def test_la_boutique_enregistre_ses_familles(self):
        ids = [str(family("Bijoux et accessoires").pk), str(family("Tenues africaines").pk)]
        response = self.client.patch(self.url, {"product_families": ids}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(sorted(response.data["product_families"]), sorted(ids))
        mine = self.client.get("/api/vendors/mine/")
        self.assertEqual(sorted(mine.data[0]["product_families"]), sorted(ids))  # liste de boutiques

    def test_liste_vide_toutes_les_familles(self):
        self.vendor.product_families.set([family("Maquillage")])
        response = self.client.patch(self.url, {"product_families": []}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["product_families"], [])

    def test_une_sous_categorie_est_refusee(self):
        robes = Category.objects.get(name="Robes")
        response = self.client.patch(self.url, {"product_families": [str(robes.pk)]}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.vendor.product_families.count(), 0)

    def test_un_employe_sans_droit_sur_les_parametres_ne_peut_pas_changer(self):
        employee = User.objects.create_user(username="emp", email="emp@exemple.sn", password="x")
        VendorStaff.objects.create(
            vendor=self.vendor, user=employee, role=VendorStaffRole.STAFF,
            can_manage_products=True, can_manage_settings=False,
        )
        client = APIClient()
        client.force_authenticate(employee)
        response = client.patch(self.url, {"product_families": [str(family("Maquillage").pk)]}, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.vendor.product_families.count(), 0)


class ProductFamiliesAtSignupTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(username="awa", email="awa@exemple.sn", password="x")
        self.client.force_authenticate(self.user)

    def create(self, sells):
        body = {
            "name": "Awa Mode", "sells": sells, "theme": "BISSAP",
            "wave_number": "770000001", "whatsapp_number": "770000002",
        }
        response = self.client.post("/api/vendors/", body, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        return Vendor.objects.get(name="Awa Mode")

    def names(self, vendor):
        return sorted(vendor.product_families.values_list("name", flat=True))

    def test_mode_et_bijoux(self):
        vendor = self.create(["mode", "bijoux"])
        self.assertEqual(self.names(vendor), ["Bijoux et accessoires", "Mode et vêtements", "Tenues africaines"])

    def test_soins_et_parfums(self):
        vendor = self.create(["soins", "parfums"])
        self.assertEqual(
            self.names(vendor),
            ["Hygiène & Bain", "Parfums & Fragrances", "Soins du corps", "Soins du visage"],
        )

    def test_epicerie_bio(self):
        vendor = self.create(["epicerie"])
        self.assertEqual(self.names(vendor), ["Épicerie bio et naturelle"])

    def test_autre_chose_laisse_toutes_les_familles(self):
        vendor = self.create(["bijoux", "autre"])
        self.assertEqual(self.names(vendor), [])

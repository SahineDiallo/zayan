"""Création de la boutique depuis l'assistant : adresse, ce qu'elle vend, thème et site (spec D2 §3.3)."""
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from catalog.tests.factories import make_vendor
from storefront.document import sells_text
from storefront.models import StorefrontPage
from vendors.models import Vendor

User = get_user_model()
VENDORS = "/api/vendors/"
SLUG_CHECK = "/api/vendors/slug-check/"


class SellsTextTests(TestCase):
    def test_sells_text(self):
        self.assertEqual(sells_text(["parfums", "soins", "bijoux"]), "Soins, parfums et bijoux, à commander en ligne.")
        self.assertEqual(sells_text(["mode"]), "Mode, à commander en ligne.")
        self.assertEqual(sells_text(["autre"]), "Découvrez notre sélection, à commander en ligne.")
        self.assertEqual(sells_text(["cheveux", "cheveux", "naturel"]),
                         "Produits capillaires et produits naturels, à commander en ligne.")


class SignupShopTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(username="awa", email="awa@exemple.sn", password="x")
        self.client.force_authenticate(self.user)

    def create(self, **extra):
        body = {
            "name": "Awa Beauté", "sells": ["soins", "parfums"], "theme": "BISSAP",
            "wave_number": "770000001", "whatsapp_number": "770000002", **extra,
        }
        return self.client.post(VENDORS, body, format="json")

    def test_creation_avec_site(self):
        r = self.create()
        self.assertEqual(r.status_code, 201, r.content)
        vendor = Vendor.objects.get(name="Awa Beauté")
        self.assertEqual(vendor.slug, "awa-beaute")
        self.assertEqual(vendor.sells, ["soins", "parfums"])
        self.assertEqual(vendor.status, "APPROVED")
        self.assertEqual(vendor.subscription_status, "TRIALING")
        page = StorefrontPage.objects.get(vendor=vendor)
        self.assertEqual(page.draft, page.published)
        self.assertEqual(page.draft["theme"], "BISSAP")
        hero = page.draft["sections"][0]
        self.assertEqual(hero["type"], "hero")
        self.assertEqual(hero["settings"]["slides"][0]["text"], "Soins et parfums, à commander en ligne.")
        self.assertIsNotNone(page.published_at)
        self.assertIsNone(page.published_by)

    def test_slug_choisi(self):
        self.assertEqual(self.create(slug="glow-co").status_code, 201)
        self.assertTrue(Vendor.objects.filter(slug="glow-co", name="Awa Beauté").exists())

    def test_slug_pris_400(self):
        make_vendor(name="Glow Co")
        r = self.create(slug="glow-co")
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("slug", r.json())
        self.assertEqual(r.json()["suggestion"], "glow-co-2")
        self.assertFalse(Vendor.objects.filter(name="Awa Beauté").exists())

    def test_slug_reserve_400(self):
        self.assertEqual(self.create(slug="app").status_code, 400)

    def test_slug_mal_forme_400(self):
        self.assertEqual(self.create(slug="Glow Co").status_code, 400)

    def test_sans_slug(self):
        make_vendor(name="Awa-Beaute")  # autre nom, même adresse
        r = self.create()
        self.assertEqual(r.status_code, 201, r.content)
        self.assertTrue(Vendor.objects.filter(slug="awa-beaute-2").exists())

    def test_sells_vide_ou_inconnu_400(self):
        self.assertEqual(self.create(sells=[]).status_code, 400)
        self.assertEqual(self.create(sells=["voitures"]).status_code, 400)

    def test_theme_inconnu_400(self):
        self.assertEqual(self.create(theme="AUTRE").status_code, 400)

    def test_creation_atomique(self):
        with mock.patch("storefront.document.create_starter_site", side_effect=RuntimeError("panne")):
            with self.assertRaises(RuntimeError):
                self.create()
        self.assertFalse(Vendor.objects.filter(name="Awa Beauté").exists())

    def test_slug_check(self):
        make_vendor(name="Glow Co")
        free = self.client.get(SLUG_CHECK, {"slug": "awa-beaute"}).json()
        self.assertEqual(free, {"slug": "awa-beaute", "available": True, "suggestion": None, "name_available": True})
        taken = self.client.get(SLUG_CHECK, {"slug": "glow-co"}).json()
        self.assertEqual(taken, {"slug": "glow-co", "available": False, "suggestion": "glow-co-2", "name_available": True})
        normalized = self.client.get(SLUG_CHECK, {"slug": "Glow Co"}).json()
        self.assertEqual(normalized["slug"], "glow-co")

    def test_slug_check_nom_deja_pris(self):
        make_vendor(name="Glow Co")
        r = self.client.get(SLUG_CHECK, {"slug": "glow-co-paris", "name": "Glow Co"}).json()
        self.assertFalse(r["name_available"])

    def test_slug_check_connecte_seulement(self):
        self.client.force_authenticate(None)
        self.assertIn(self.client.get(SLUG_CHECK, {"slug": "x"}).status_code, (401, 403))

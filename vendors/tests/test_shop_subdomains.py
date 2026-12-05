"""Sous-domaines des boutiques ({slug}.zayan-sn.com).

Le slug d'une boutique sert de nom d'hôte : il doit être un nom DNS valide
(lettres minuscules, chiffres, tirets), ne pas prendre le nom d'un service
existant (www, api, marchands…) et rester unique. Le frontend applique la même
règle (frontend/src/lib/shopUrl.ts) pour décider si une boutique a un
sous-domaine ou garde l'adresse /boutiques/{slug}.
"""
from io import StringIO

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APITestCase

from catalog.tests.factories import make_vendor
from vendors.models import Vendor, VendorStatus
from vendors.subdomains import is_valid_shop_subdomain


class ShopSubdomainRuleTests(TestCase):
    def test_valid_slugs(self):
        for slug in ["awa", "boutique-dawa", "glow-co", "a", "shop2", "7cosmetiques"]:
            self.assertTrue(is_valid_shop_subdomain(slug), slug)

    def test_invalid_slugs(self):
        for slug in [
            "",
            "awa_cosmetiques",  # tiret bas interdit dans un nom d'hôte
            "-awa",
            "awa-",
            "Awa",
            "awa.shop",
            "ab--cd",  # réservé aux noms internationalisés (xn--)
            "a" * 64,
        ]:
            self.assertFalse(is_valid_shop_subdomain(slug), slug)

    def test_reserved_names_are_invalid(self):
        for slug in ["www", "api", "marchands", "admin"]:
            self.assertFalse(is_valid_shop_subdomain(slug), slug)


class ShopSlugGenerationTests(TestCase):
    def test_underscore_becomes_hyphen(self):
        vendor = make_vendor(name="Awa_Cosmetiques")
        self.assertEqual(vendor.slug, "awa-cosmetiques")

    def test_accents_and_symbols(self):
        self.assertEqual(make_vendor(name="Ndèye & Co").slug, "ndeye-co")

    def test_reserved_name_gets_a_prefix(self):
        vendor = make_vendor(name="Marchands")
        self.assertEqual(vendor.slug, "boutique-marchands")
        self.assertTrue(is_valid_shop_subdomain(vendor.slug))

    def test_name_without_letters_gets_a_fallback(self):
        self.assertEqual(make_vendor(name="!!!").slug, "ma-boutique")

    def test_two_names_with_the_same_slug_stay_unique(self):
        first = make_vendor(name="Glow & Co")
        second = make_vendor(name="Glow Co")
        self.assertEqual(first.slug, "glow-co")
        self.assertEqual(second.slug, "glow-co-2")

    def test_long_name_is_cut_to_the_field_length(self):
        vendor = make_vendor(name="Une boutique au nom vraiment très très long pour un nom de domaine")
        self.assertLessEqual(len(vendor.slug), 50)
        self.assertTrue(is_valid_shop_subdomain(vendor.slug))

    def test_renaming_keeps_the_slug(self):
        vendor = make_vendor(name="Awa Beauté")
        vendor.name = "Awa Beauté Dakar"
        vendor.save()
        vendor.refresh_from_db()
        self.assertEqual(vendor.slug, "awa-beaute")

    def test_slug_given_explicitly_is_kept(self):
        vendor = Vendor.objects.create(name="Boutique test", slug="awa_ancienne", wave_number="770000001")
        self.assertEqual(vendor.slug, "awa_ancienne")


class VerifierSousDomainesCommandTests(TestCase):
    def test_lists_only_invalid_slugs_with_a_suggestion(self):
        make_vendor(name="Boutique valide")
        Vendor.objects.create(name="Awa Ancienne", slug="awa_ancienne", wave_number="770000001")

        out = StringIO()
        call_command("verifier_sous_domaines", stdout=out)
        output = out.getvalue()

        self.assertIn("awa_ancienne", output)
        self.assertIn("awa-ancienne", output)
        self.assertNotIn("boutique-valide", output)

    def test_all_valid(self):
        make_vendor(name="Boutique valide")
        out = StringIO()
        call_command("verifier_sous_domaines", stdout=out)
        self.assertIn("Toutes les boutiques", out.getvalue())


class PublicVendorSitemapTests(APITestCase):
    URL = "/api/public/vendor-sitemap/"

    def test_lists_only_public_shops(self):
        visible = make_vendor(name="Boutique visible")
        make_vendor(name="Boutique en attente", status=VendorStatus.PENDING)
        inactive = make_vendor(name="Boutique éteinte")
        inactive.is_active = False
        inactive.save(update_fields=["is_active"])
        lapsed = make_vendor(name="Boutique impayée")
        lapsed.subscription_status = "PAST_DUE"
        lapsed.save(update_fields=["subscription_status"])

        r = self.client.get(self.URL)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([v["slug"] for v in r.data], [visible.slug])
        self.assertIn("updated_at", r.data[0])

    def test_not_paginated(self):
        for i in range(25):
            make_vendor(name=f"Boutique {i}")
        r = self.client.get(self.URL)
        self.assertEqual(len(r.data), 25)

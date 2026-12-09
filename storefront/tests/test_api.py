from django.utils import timezone
from rest_framework.test import APIClient

from catalog.tests.factories import make_product, make_user, make_vendor, make_vendor_owner
from storefront.document import starter_document
from storefront.models import StorefrontPage
from storefront.tests.helpers import StorefrontTestCase, full_document, section
from vendors.models import VendorStaff, VendorStaffRole
from vendors.plans import VendorPlan

DRAFT = "/api/storefront/draft/"
PUBLISH = "/api/storefront/publish/"
DISCARD = "/api/storefront/discard/"
PREVIEW = "/api/storefront/preview/"


def public(slug):
    return f"/api/public/shops/{slug}/storefront/"


class StorefrontApiTests(StorefrontTestCase):
    def setUp(self):
        self.vendor = make_vendor(plan=VendorPlan.WURUS)
        self.owner = make_vendor_owner(self.vendor)
        self.client = APIClient()
        self.client.force_authenticate(self.owner)

    def get_draft(self):
        r = self.client.get(DRAFT, {"vendor": str(self.vendor.id)})
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()

    def put(self, document, version):
        return self.client.put(DRAFT, {"vendor": str(self.vendor.id), "document": document, "version": version},
                               format="json")

    def publish(self, version):
        return self.client.post(PUBLISH, {"vendor": str(self.vendor.id), "version": version}, format="json")

    # --- Brouillon ---------------------------------------------------------
    def test_draft_cree_l_accueil_de_depart(self):
        body = self.get_draft()
        self.assertEqual(body["version"], 1)
        self.assertIsNone(body["published_at"])
        self.assertEqual(body["document"]["sections"][0]["type"], "hero")
        self.assertEqual(body["unpublished_changes"], len(body["document"]["sections"]) + 1)
        self.assertTrue(StorefrontPage.objects.filter(vendor=self.vendor).exists())

    def test_put_incremente_la_version(self):
        body = self.get_draft()
        doc = body["document"]
        doc["brand_color"] = "#B0174F"
        r = self.put(doc, body["version"])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["version"], 2)
        self.assertEqual(StorefrontPage.objects.get(vendor=self.vendor).draft["brand_color"], "#B0174F")

    def test_put_version_perimee_409(self):
        body = self.get_draft()
        self.assertEqual(self.put(body["document"], body["version"]).status_code, 200)
        r = self.put(body["document"], body["version"])
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.json()["code"], "draft_conflict")

    def test_put_document_invalide_400(self):
        body = self.get_draft()
        body["document"]["sections"][0]["settings"]["slides"][0]["title"] = "a" * 81
        r = self.put(body["document"], body["version"])
        self.assertEqual(r.status_code, 400, r.content)
        self.assertEqual(r.json()["code"], "invalid_document")
        self.assertIn("sections[0].settings.slides[0].title", r.json()["errors"])

    def test_put_theme_hors_offre_403(self):
        self.vendor.plan = VendorPlan.LINGUERE
        self.vendor.save()
        body = self.get_draft()
        body["document"]["theme"] = "SALOUM"
        r = self.put(body["document"], body["version"])
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual((r.json()["code"], r.json()["key"]), ("plan_limit", "storefront_themes"))

    def test_put_theme_teranga_en_janq_bi_200(self):
        self.vendor.plan = VendorPlan.DIANKH_BI
        self.vendor.save()
        body = self.get_draft()
        body["document"]["theme"] = "TERANGA"
        r = self.put(body["document"], body["version"])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self.get_draft()["document"]["theme"], "TERANGA")

    def test_put_theme_hors_offre_garde_apres_descente_200(self):
        body = self.get_draft()
        body["document"]["theme"] = "SALOUM"
        self.assertEqual(self.put(body["document"], body["version"]).status_code, 200)
        self.vendor.plan = VendorPlan.LINGUERE
        self.vendor.save()
        body = self.get_draft()
        body["document"]["brand_color"] = "#123456"
        r = self.put(body["document"], body["version"])
        self.assertEqual(r.status_code, 200, r.content)
        body["document"]["theme"] = "BISSAP"
        r = self.put(body["document"], r.json()["version"])
        self.assertEqual(r.status_code, 200, r.content)
        body["document"]["theme"] = "SALOUM"
        self.assertEqual(self.put(body["document"], r.json()["version"]).status_code, 403)

    # --- Publication -------------------------------------------------------
    def test_publish_copie_le_brouillon(self):
        body = self.get_draft()
        r = self.publish(body["version"])
        self.assertEqual(r.status_code, 200, r.content)
        page = StorefrontPage.objects.get(vendor=self.vendor)
        self.assertEqual(page.published, page.draft)
        self.assertEqual(page.published_by, self.owner)
        self.assertIsNotNone(r.json()["published_at"])
        self.assertEqual(self.get_draft()["unpublished_changes"], 0)

    def test_publish_version_perimee_409(self):
        body = self.get_draft()
        self.assertEqual(self.put(body["document"], body["version"]).status_code, 200)
        r = self.publish(body["version"])
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIsNone(StorefrontPage.objects.get(vendor=self.vendor).published)

    def test_discard(self):
        body = self.get_draft()
        self.publish(body["version"])
        doc = body["document"]
        doc["brand_color"] = "#000000"
        version = self.put(doc, body["version"]).json()["version"]
        r = self.client.post(DISCARD, {"vendor": str(self.vendor.id)}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["document"], StorefrontPage.objects.get(vendor=self.vendor).published)
        self.assertGreater(r.json()["version"], version)
        self.assertEqual(self.get_draft()["unpublished_changes"], 0)

    # --- Aperçu ------------------------------------------------------------
    def test_preview_n_enregistre_rien(self):
        doc = full_document(self.vendor)
        r = self.client.post(PREVIEW, {"vendor": str(self.vendor.id), "document": doc}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        page = r.json()
        products = next(s for s in page["sections"] if s["type"] == "products")
        self.assertEqual(len(products["settings"]["products"]), 2)
        self.assertIn("name", products["settings"]["products"][0])
        hero = page["sections"][0]["settings"]["slides"][0]
        self.assertTrue(hero["image"]["url"])
        self.assertEqual(hero["image"]["alt"], "Pot de beurre de karité")
        self.assertFalse(StorefrontPage.objects.filter(vendor=self.vendor).exists())

    def test_preview_refuse_produit_d_une_autre_boutique(self):
        doc = full_document(self.vendor)
        doc["sections"][3]["settings"]["products"].append(str(make_product(make_vendor()).id))
        r = self.client.post(PREVIEW, {"vendor": str(self.vendor.id), "document": doc}, format="json")
        self.assertEqual(r.status_code, 400, r.content)

    # --- Page publique ------------------------------------------------------
    def publish_document(self, doc):
        page, _ = StorefrontPage.objects.get_or_create(vendor=self.vendor, defaults={"draft": doc})
        page.draft = page.published = doc
        page.published_at = timezone.now()
        page.save()

    def test_public_sans_connexion(self):
        self.publish_document(full_document(self.vendor))
        r = APIClient().get(public(self.vendor.slug))
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["theme"], "KARITE")
        self.assertEqual(len(r.json()["sections"]), 11)

    def test_public_accueil_de_depart_si_rien_publie(self):
        r = APIClient().get(public(self.vendor.slug))
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["sections"][0]["type"], "hero")

    def test_public_404_boutique_non_publique(self):
        self.vendor.status = "PENDING"
        self.vendor.save()
        self.assertEqual(APIClient().get(public(self.vendor.slug)).status_code, 404)

    def test_public_theme_effectif_apres_descente(self):
        doc = starter_document(self.vendor, theme="SALOUM")
        doc["fonts"] = 3
        self.publish_document(doc)
        self.vendor.plan = VendorPlan.DIANKH_BI
        self.vendor.save()
        body = APIClient().get(public(self.vendor.slug)).json()
        self.assertEqual((body["theme"], body["fonts"], body["brand_color"]), ("KARITE", 1, doc["brand_color"]))

    def test_public_retire_produit_archive_et_section_vide(self):
        product = make_product(self.vendor)
        kept = make_product(self.vendor)
        doc = starter_document(self.vendor)
        doc["sections"] = [
            section("products", {"title": "A", "products": [str(product.id), str(kept.id)]}),
            section("products", {"title": "B", "products": [str(product.id)]}),
        ]
        self.publish_document(doc)
        product.is_archived = True
        product.save()
        body = APIClient().get(public(self.vendor.slug)).json()
        self.assertEqual([s["settings"]["title"] for s in body["sections"]], ["A"])
        self.assertEqual([p["name"] for p in body["sections"][0]["settings"]["products"]], [kept.name])

    def test_public_retire_section_masquee(self):
        doc = starter_document(self.vendor)
        doc["sections"][0]["hidden"] = True
        self.publish_document(doc)
        body = APIClient().get(public(self.vendor.slug)).json()
        self.assertNotIn("hero", [s["type"] for s in body["sections"]])

    # --- Droits ------------------------------------------------------------
    def staff(self, **flags):
        user = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=user, role=VendorStaffRole.STAFF, **flags)
        client = APIClient()
        client.force_authenticate(user)
        return client

    def test_employe_sans_permission_403(self):
        client = self.staff(can_manage_storefront=False)
        self.assertEqual(client.get(DRAFT, {"vendor": str(self.vendor.id)}).status_code, 403)

    def test_employe_avec_permission_200(self):
        client = self.staff(can_manage_storefront=True)
        self.assertEqual(client.get(DRAFT, {"vendor": str(self.vendor.id)}).status_code, 200)

    def test_employe_suspendu_403(self):
        client = self.staff(can_manage_storefront=True, suspended_at=timezone.now())
        self.assertEqual(client.get(DRAFT, {"vendor": str(self.vendor.id)}).status_code, 403)

    def test_autre_boutique_403(self):
        other = make_vendor()
        self.assertEqual(self.client.get(DRAFT, {"vendor": str(other.id)}).status_code, 403)
        r = self.client.post(PREVIEW, {"vendor": str(other.id), "document": {}}, format="json")
        self.assertEqual(r.status_code, 403)

    def test_anonyme_refuse(self):
        self.assertIn(APIClient().get(DRAFT, {"vendor": str(self.vendor.id)}).status_code, (401, 403))

    def test_boutique_inconnue_404(self):
        self.assertEqual(self.client.get(DRAFT, {"vendor": "00000000-0000-0000-0000-000000000000"}).status_code, 404)

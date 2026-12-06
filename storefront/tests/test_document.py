import copy

from django.db import IntegrityError, transaction

from catalog.tests.factories import make_category, make_product, make_vendor
from storefront.document import InvalidDocument, count_changes, starter_document, validate_document
from storefront.models import StorefrontPage
from storefront.tests.helpers import (
    StorefrontTestCase, full_document, link, make_gamme, make_image, section,
)
from vendors.entitlements import PlanLimitReached
from vendors.plans import VendorPlan


class ValidateDocumentTests(StorefrontTestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.doc = full_document(self.vendor)

    def errors(self, doc, vendor=None):
        with self.assertRaises(InvalidDocument) as ctx:
            validate_document(vendor or self.vendor, doc)
        return ctx.exception.errors

    def test_document_complet_valide(self):
        clean = validate_document(self.vendor, self.doc)
        self.assertEqual(len(clean["sections"]), 11)
        self.assertEqual(clean["sections"][0]["settings"]["slides"][0]["title"], "Des soins nés du karité")
        self.assertEqual({s["type"] for s in clean["sections"]}, {
            "hero", "categories", "gammes", "products", "category_products", "new_arrivals",
            "image_text", "promo", "features", "testimonials", "faq",
        })

    def test_cles_inconnues_retirees(self):
        self.doc["pirate"] = True
        self.doc["sections"][5]["settings"]["pirate"] = 1
        clean = validate_document(self.vendor, self.doc)
        self.assertNotIn("pirate", clean)
        self.assertNotIn("pirate", clean["sections"][5]["settings"])

    def test_type_inconnu(self):
        self.doc["sections"][0]["type"] = "carrousel"
        self.assertIn("sections[0].type", self.errors(self.doc))

    def test_titre_trop_long(self):
        self.doc["sections"][0]["settings"]["slides"][0]["title"] = "a" * 81
        self.assertIn("sections[0].settings.slides[0].title", self.errors(self.doc))

    def test_bouton_sans_lien(self):
        self.doc["sections"][0]["settings"]["slides"][0]["button_link"] = None
        self.assertIn("sections[0].settings.slides[0].button_link", self.errors(self.doc))

    def test_produit_d_une_autre_boutique(self):
        stranger = make_product(make_vendor())
        self.doc["sections"][3]["settings"]["products"].append(str(stranger.id))
        self.assertIn("sections[3].settings.products", self.errors(self.doc))

    def test_image_d_une_autre_boutique(self):
        foreign = make_image(make_vendor())
        self.doc["sections"][6]["settings"]["image"]["id"] = str(foreign.id)
        self.assertIn("sections[6].settings.image.id", self.errors(self.doc))

    def test_gamme_d_une_autre_boutique(self):
        foreign = make_gamme(make_vendor())
        self.doc["sections"][2]["settings"]["gammes"] = [str(foreign.id)]
        self.assertIn("sections[2].settings.gammes", self.errors(self.doc))

    def test_categorie_sans_produit_de_la_boutique(self):
        self.doc["sections"][4]["settings"]["category"] = str(make_category().id)
        self.assertIn("sections[4].settings.category", self.errors(self.doc))

    def test_produit_archive_garde_dans_le_brouillon(self):
        product = make_product(self.vendor)
        self.doc["sections"][3]["settings"]["products"].append(str(product.id))
        product.is_archived = True
        product.save()
        clean = validate_document(self.vendor, self.doc)
        self.assertIn(str(product.id), clean["sections"][3]["settings"]["products"])

    def test_produit_supprime_retire_sans_erreur(self):
        product = make_product(self.vendor)
        self.doc["sections"][3]["settings"]["products"].append(str(product.id))
        product_id = str(product.id)
        product.delete()
        clean = validate_document(self.vendor, self.doc)
        self.assertNotIn(product_id, clean["sections"][3]["settings"]["products"])

    def test_plus_de_20_sections(self):
        self.doc["sections"] = [section("new_arrivals", {"title": "", "count": 4}) for _ in range(21)]
        self.assertIn("sections", self.errors(self.doc))

    def test_identifiants_de_section_uniques(self):
        self.doc["sections"][1]["id"] = self.doc["sections"][0]["id"]
        self.assertIn("sections[1].id", self.errors(self.doc))

    def test_lien_url_https_seulement(self):
        promo = self.doc["sections"][7]["settings"]
        for bad in ("javascript:alert(1)", "data:text/html,x", "http://a.sn", "https://"):
            promo["button_link"] = link("url", bad)
            self.assertIn("sections[7].settings.button_link.value", self.errors(copy.deepcopy(self.doc)), bad)
        promo["button_link"] = link("url", "https://a.sn/promo")
        validate_document(self.vendor, self.doc)

    def test_lien_page_connue_seulement(self):
        self.doc["site"]["menu"][0]["link"] = link("page", "/admin")
        self.assertIn("site.menu[0].link.value", self.errors(self.doc))

    def test_reseaux_sociaux_sur_leur_domaine(self):
        self.doc["site"]["footer"]["instagram"] = "https://evil.sn/awa"
        self.assertIn("site.footer.instagram", self.errors(copy.deepcopy(self.doc)))
        self.doc["site"]["footer"]["instagram"] = "https://instagram.com/awa"
        validate_document(self.vendor, self.doc)

    def test_couleur_format(self):
        for bad in ("red", "#FFF", "#GGGGGG", ""):
            self.doc["brand_color"] = bad
            self.assertIn("brand_color", self.errors(copy.deepcopy(self.doc)), bad)

    def test_theme_et_polices(self):
        self.doc["theme"] = "COSMIKA"
        self.doc["fonts"] = 4
        errors = self.errors(self.doc)
        self.assertIn("theme", errors)
        self.assertIn("fonts", errors)

    def test_diapositives_limitees_par_l_offre(self):
        vendor = make_vendor(plan=VendorPlan.DIANKH_BI)
        doc = full_document(vendor)
        slide = doc["sections"][0]["settings"]["slides"][0]
        doc["sections"][0]["settings"]["slides"] = [slide, dict(slide)]
        doc["sections"] = [s for s in doc["sections"] if s["type"] != "testimonials"]
        with self.assertRaises(PlanLimitReached) as ctx:
            validate_document(vendor, doc)
        self.assertEqual(ctx.exception.detail["key"], "banners")

    def test_produits_choisis_limites_par_l_offre(self):
        vendor = make_vendor(plan=VendorPlan.DIANKH_BI)
        doc = full_document(vendor)
        doc["sections"] = [s for s in doc["sections"] if s["type"] in ("products", "new_arrivals")]
        with self.assertRaises(PlanLimitReached) as ctx:
            validate_document(vendor, doc)
        self.assertEqual(ctx.exception.detail["key"], "featured_products")

    def test_temoignages_limites_par_l_offre(self):
        vendor = make_vendor(plan=VendorPlan.LINGUERE)
        doc = full_document(vendor)
        with self.assertRaises(PlanLimitReached) as ctx:
            validate_document(vendor, doc)
        self.assertEqual(ctx.exception.detail["key"], "testimonials")


class StarterAndChangesTests(StorefrontTestCase):
    def test_accueil_de_depart(self):
        vendor = make_vendor(plan=VendorPlan.LINGUERE)
        make_product(vendor, category=make_category())
        make_product(vendor, category=make_category())
        doc = starter_document(vendor)
        self.assertEqual(doc["theme"], "KARITE")
        self.assertEqual([s["type"] for s in doc["sections"]],
                         ["hero", "categories", "new_arrivals", "features"])
        validate_document(vendor, doc)

    def test_accueil_de_depart_sans_produit(self):
        vendor = make_vendor(plan=VendorPlan.DIANKH_BI)
        doc = starter_document(vendor)
        self.assertNotIn("categories", [s["type"] for s in doc["sections"]])
        validate_document(vendor, doc)

    def test_count_changes(self):
        vendor = make_vendor()
        doc = full_document(vendor)
        self.assertEqual(count_changes(doc, copy.deepcopy(doc)), 0)
        changed = copy.deepcopy(doc)
        changed["brand_color"] = "#B0174F"
        changed["sections"].insert(0, changed["sections"].pop(3))
        self.assertEqual(count_changes(changed, doc), 2)
        self.assertEqual(count_changes({**doc, "sections": doc["sections"][:3]}, None), 4)

    def test_une_page_par_boutique(self):
        vendor = make_vendor()
        doc = starter_document(vendor)
        StorefrontPage.objects.create(vendor=vendor, draft=doc)
        with self.assertRaises(IntegrityError), transaction.atomic():
            StorefrontPage.objects.create(vendor=vendor, draft=doc)

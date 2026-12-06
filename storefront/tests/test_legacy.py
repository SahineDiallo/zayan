import importlib

from django.apps import apps

from catalog.tests.factories import make_product, make_vendor
from storefront.document import validate_document
from storefront.legacy import LEGACY_THEME, legacy_document
from storefront.models import StorefrontImage, StorefrontPage
from storefront.tests.helpers import StorefrontTestCase, upload
from vendors.models import VendorBanner, VendorTestimonial
from vendors.plans import VendorPlan

migration = importlib.import_module("storefront.migrations.0002_reprise_des_anciens_modeles")


def convert(vendor):
    return legacy_document(vendor, Banner=VendorBanner, Testimonial=VendorTestimonial, Image=StorefrontImage)


def types(doc):
    return [s["type"] for s in doc["sections"]]


class LegacyDocumentTests(StorefrontTestCase):
    def shop(self, template="MINIMAL", plan=VendorPlan.WURUS, **fields):
        vendor = make_vendor(plan=plan)
        vendor.storefront_template = template
        for key, value in fields.items():
            setattr(vendor, key, value)
        vendor.save()
        return vendor

    def test_chaque_ancien_modele_a_son_theme(self):
        expected = {"MINIMAL": "SALOUM", "EDITORIAL": "SALOUM", "SPLIT": "BISSAP", "PANORAMA": "BISSAP",
                    "COSMIKA": "KARITE", "VITRINE": "KARITE"}
        self.assertEqual(LEGACY_THEME, expected)
        for template, theme in expected.items():
            self.assertEqual(convert(self.shop(template))["theme"], theme, template)

    def test_theme_ramene_a_l_offre(self):
        self.assertEqual(convert(self.shop("COSMIKA", VendorPlan.DIANKH_BI))["theme"], "KARITE")
        self.assertEqual(convert(self.shop("MINIMAL", VendorPlan.LINGUERE))["theme"], "KARITE")
        self.assertEqual(convert(self.shop("SPLIT", VendorPlan.LINGUERE))["theme"], "BISSAP")

    def test_bannieres_dans_l_ordre(self):
        vendor = self.shop()
        second = VendorBanner.objects.create(vendor=vendor, image=upload("b.png"), position=2)
        first = VendorBanner.objects.create(vendor=vendor, image=upload("a.png"), position=1)
        slides = convert(vendor)["sections"][0]["settings"]["slides"]
        names = [StorefrontImage.objects.get(pk=s["image"]["id"]).image.name for s in slides]
        self.assertEqual(names, [first.image.name, second.image.name])

    def test_bannieres_limitees_par_l_offre(self):
        vendor = self.shop(plan=VendorPlan.DIANKH_BI)
        for position in range(3):
            VendorBanner.objects.create(vendor=vendor, image=upload(f"{position}.png"), position=position)
        self.assertEqual(len(convert(vendor)["sections"][0]["settings"]["slides"]), 1)

    def test_banniere_unique_si_pas_de_bannieres(self):
        vendor = self.shop(banner=upload("seule.png"))
        slides = convert(vendor)["sections"][0]["settings"]["slides"]
        self.assertEqual(len(slides), 1)
        self.assertEqual(StorefrontImage.objects.get(pk=slides[0]["image"]["id"]).image.name, vendor.banner.name)

    def test_sans_image_diapositive_en_aplat(self):
        slides = convert(self.shop())["sections"][0]["settings"]["slides"]
        self.assertEqual(len(slides), 1)
        self.assertIsNone(slides[0]["image"])

    def test_titre_et_sous_titre_repris(self):
        vendor = self.shop(storefront_headline="Bienvenue chez Awa", storefront_subheadline="Soins naturels")
        slide = convert(vendor)["sections"][0]["settings"]["slides"][0]
        self.assertEqual((slide["title"], slide["text"]), ("Bienvenue chez Awa", "Soins naturels"))

    def test_titre_par_defaut_nom_de_la_boutique(self):
        vendor = self.shop()
        self.assertEqual(convert(vendor)["sections"][0]["settings"]["slides"][0]["title"], vendor.name)

    def test_produits_en_vedette_repris_si_presents(self):
        vendor = self.shop()
        self.assertEqual(types(convert(vendor)), ["hero", "new_arrivals"])
        products = [make_product(vendor), make_product(vendor)]
        vendor.featured_products.set(products)
        doc = convert(vendor)
        self.assertEqual(types(doc), ["hero", "products", "new_arrivals"])
        self.assertEqual(set(doc["sections"][1]["settings"]["products"]), {str(p.id) for p in products})

    def test_produits_en_vedette_absents_sur_janq_bi(self):
        vendor = self.shop(plan=VendorPlan.DIANKH_BI)
        vendor.featured_products.set([make_product(vendor)])
        self.assertNotIn("products", types(convert(vendor)))

    def test_temoignages_repris_si_presents(self):
        vendor = self.shop()
        VendorTestimonial.objects.create(vendor=vendor, author_name="Fatou", quote="Très bien", rating=5)
        doc = convert(vendor)
        self.assertEqual(types(doc)[-1], "testimonials")
        self.assertEqual(doc["sections"][-1]["settings"]["items"][0]["author"], "Fatou")

    def test_temoignages_limites_par_l_offre(self):
        vendor = self.shop(plan=VendorPlan.DALINCOR)
        for i in range(5):
            VendorTestimonial.objects.create(vendor=vendor, author_name=f"Cliente {i}", quote="Bien", position=i)
        items = convert(vendor)["sections"][-1]["settings"]["items"]
        self.assertEqual([i["author"] for i in items], ["Cliente 0", "Cliente 1", "Cliente 2"])

    def test_document_repris_valide(self):
        vendor = self.shop("COSMIKA", storefront_headline="Bienvenue")
        VendorBanner.objects.create(vendor=vendor, image=upload("a.png"), position=0)
        vendor.featured_products.set([make_product(vendor)])
        VendorTestimonial.objects.create(vendor=vendor, author_name="Fatou", quote="Très bien", rating=4)
        validate_document(vendor, convert(vendor))

    def test_migration_publie(self):
        vendor = self.shop("SPLIT")
        migration.forward(apps, None)
        page = StorefrontPage.objects.get(vendor=vendor)
        self.assertEqual(page.published, page.draft)
        self.assertIsNotNone(page.published_at)
        self.assertEqual(page.draft["theme"], "BISSAP")
        migration.forward(apps, None)  # une seconde fois ne refait rien
        self.assertEqual(StorefrontPage.objects.filter(vendor=vendor).count(), 1)

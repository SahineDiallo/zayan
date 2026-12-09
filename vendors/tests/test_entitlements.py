"""Droits de l'offre (sous-projet C2, tâche 1) : module vendors/entitlements.py,
erreur 403 `plan_limit` unique, usage servi par /vendors/mine/.

Les attendus reprennent la spec zayan-notes/specs/2026-12-05-controle-offres-design.md (§3, §4).
"""
from rest_framework.test import APITestCase

from catalog.models import Location
from catalog.tests.factories import make_product, make_vendor, make_vendor_owner
from vendors.entitlements import (
    PlanLimitReached, check_limit, check_theme, effective_theme, required_plan, require_feature,
)
from vendors.models import VendorTestimonial
from vendors.plans import VendorPlan


def plan_limit_body(detail, kind, key, limit, used, plan, plan_name, price):
    return {
        "code": "plan_limit", "detail": detail, "kind": kind, "key": key, "limit": limit, "used": used,
        "required_plan": plan, "required_plan_name": plan_name, "required_plan_price_month": price,
    }


class EntitlementTests(APITestCase):
    def shop(self, plan, **fields):
        vendor = make_vendor()
        vendor.plan = plan
        for key, value in fields.items():
            setattr(vendor, key, value)
        vendor.save()
        self.client.force_authenticate(make_vendor_owner(vendor))
        return vendor

    # required_plan
    def test_required_plan(self):
        self.assertEqual(required_plan("pos"), "LINGUERE")
        self.assertEqual(required_plan("expenses"), "DALINCOR")
        self.assertEqual(required_plan("products", 31), "LINGUERE")
        self.assertEqual(required_plan("products", 600), "WURUS")
        self.assertEqual(required_plan("staff_seats", 4), "WURUS")

    # check_limit / require_feature
    def test_check_limit_below_and_at_limit(self):
        vendor = self.shop(VendorPlan.DIANKH_BI)
        check_limit(vendor, "products", 29)
        with self.assertRaises(PlanLimitReached) as ctx:
            check_limit(vendor, "products", 30)
        self.assertEqual(ctx.exception.detail, plan_limit_body(
            "Votre offre Jànq-bi permet 30 produits.", "limit", "products", 30, 30, "LINGUERE", "Lingeer", 7500,
        ))

    def test_unlimited_never_raises(self):
        vendor = self.shop(VendorPlan.WURUS)
        check_limit(vendor, "products", 100000)

    def test_require_feature_body(self):
        vendor = self.shop(VendorPlan.DIANKH_BI)
        with self.assertRaises(PlanLimitReached) as ctx:
            require_feature(vendor, "pos")
        self.assertEqual(ctx.exception.detail, plan_limit_body(
            "La caisse est incluse dans Lingeer.", "feature", "pos", None, None, "LINGUERE", "Lingeer", 7500,
        ))
        require_feature(self.shop(VendorPlan.LINGUERE), "pos")

    # Employés
    def test_staff_invite_on_free_plan_is_refused(self):
        vendor = self.shop(VendorPlan.DIANKH_BI)
        r = self.client.post("/api/vendors/staff/", {
            "vendor": str(vendor.id), "phone": "770001122", "first_name": "Awa", "last_name": "Ba",
        }, format="json")
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual(r.json(), plan_limit_body(
            "Votre offre Jànq-bi ne comprend aucun employé.", "limit", "staff_seats", 0, 0,
            "LINGUERE", "Lingeer", 7500,
        ))

    # Témoignages (Dalincor : 3)
    def test_testimonial_cap(self):
        vendor = self.shop(VendorPlan.DALINCOR)
        for i in range(2):
            VendorTestimonial.objects.create(vendor=vendor, author_name=f"A{i}", quote="Super")
        payload = {"vendor": str(vendor.id), "author_name": "Fatou", "quote": "Très bien"}
        self.assertEqual(self.client.post("/api/vendors/testimonials/", payload, format="json").status_code, 201)
        r = self.client.post("/api/vendors/testimonials/", payload, format="json")
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual((r.json()["code"], r.json()["key"], r.json()["required_plan"]),
                         ("plan_limit", "testimonials", "WURUS"))

    # Thèmes de site
    def test_check_theme_refuse_saloum_sur_lingeer(self):
        vendor = self.shop(VendorPlan.LINGUERE)
        with self.assertRaises(PlanLimitReached) as ctx:
            check_theme(vendor, "SALOUM")
        body = ctx.exception.detail
        self.assertEqual((body["code"], body["key"], body["detail"], body["required_plan"]),
                         ("plan_limit", "storefront_themes", "Le thème Saloum est inclus dans Dalincor.", "DALINCOR"))
        check_theme(vendor, "BISSAP")

    def test_check_theme_teranga_dans_toutes_les_offres(self):
        for plan in (VendorPlan.DIANKH_BI, VendorPlan.LINGUERE):
            check_theme(self.shop(plan), "TERANGA")
        with self.assertRaises(PlanLimitReached):
            check_theme(self.shop(VendorPlan.DIANKH_BI), "SALOUM")

    def test_check_theme_thiouraye_des_lingeer(self):
        check_theme(self.shop(VendorPlan.LINGUERE), "THIOURAYE")
        with self.assertRaises(PlanLimitReached) as ctx:
            check_theme(self.shop(VendorPlan.DIANKH_BI), "THIOURAYE")
        body = ctx.exception.detail
        self.assertEqual((body["detail"], body["required_plan"]), ("Le thème Thiouraye est inclus dans Lingeer.", "LINGUERE"))

    def test_effective_theme_apres_descente(self):
        self.assertEqual(effective_theme(self.shop(VendorPlan.DIANKH_BI), "SALOUM"), "KARITE")
        self.assertEqual(effective_theme(self.shop(VendorPlan.WURUS), "SALOUM"), "SALOUM")

    def test_ancien_modele_n_est_plus_modifiable(self):
        vendor = self.shop(VendorPlan.WURUS)
        r = self.client.patch(f"/api/vendors/{vendor.slug}/", {"storefront_template": "COSMIKA"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        vendor.refresh_from_db()
        self.assertNotEqual(vendor.storefront_template, "COSMIKA")

    # Produits mis en avant (Lingeer : 3)
    def test_featured_products_cap(self):
        vendor = self.shop(VendorPlan.LINGUERE)
        ids = [str(make_product(vendor).id) for _ in range(4)]
        r = self.client.patch(f"/api/vendors/{vendor.slug}/", {"featured_product_ids": ids}, format="json")
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual((r.json()["key"], r.json()["limit"], r.json()["used"]), ("featured_products", 3, 4))
        r = self.client.patch(f"/api/vendors/{vendor.slug}/", {"featured_product_ids": ids[:3]}, format="json")
        self.assertEqual(r.status_code, 200, r.content)

    # Usage servi à l'espace
    def test_mine_serves_plan_usage(self):
        vendor = self.shop(VendorPlan.DIANKH_BI)
        make_product(vendor)
        make_product(vendor)
        site = Location.objects.create(vendor=vendor, name="Boutique")
        Location.objects.create(vendor=vendor, name="Étagère A", parent=site)
        r = self.client.get("/api/vendors/mine/")
        self.assertEqual(r.status_code, 200, r.content)
        usage = r.json()[0]["plan_usage"]
        self.assertEqual(usage["products"], {"used": 2, "limit": 30})
        self.assertEqual(usage["staff_seats"], {"used": 0, "limit": 0})
        self.assertEqual(usage["stock_locations"], {"used": 1, "limit": 1})

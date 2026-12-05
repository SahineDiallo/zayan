"""Grille des offres (sous-projet C1) : valeurs servies par GET /api/plans/.

Les attendus reprennent le §3 de la spécification
(zayan-notes/specs/2026-12-05-grille-offres-design.md).
"""
from django.test import TestCase

REMOVED_FEATURES = ("custom_domain", "marketplace_boost", "advanced_analytics", "export", "analytics")


class PlanGridTests(TestCase):
    def setUp(self):
        response = self.client.get("/api/plans/")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.plans = data if isinstance(data, list) else data["results"]

    def column(self, key, sub=None):
        return [p[key][sub] if sub else p[key] for p in self.plans]

    def test_order_and_prices(self):
        self.assertEqual(self.column("code"), ["DIANKH_BI", "LINGUERE", "DALINCOR", "WURUS"])
        self.assertEqual(self.column("price_month"), [0, 7500, 12500, 17500])
        self.assertEqual(self.column("price_year"), [None, 75000, 125000, 175000])
        self.assertEqual(self.column("commission_rate"), [5, 0, 0, 0])
        self.assertEqual(self.column("recommended"), [False, False, True, False])
        self.assertEqual(self.column("billing"), ["FREE", "RECURRING", "RECURRING", "RECURRING"])

    def test_limits(self):
        self.assertEqual(self.column("limits", "products"), [30, 150, 500, None])
        self.assertEqual(self.column("limits", "staff_seats"), [0, 1, 3, 10])
        self.assertEqual(self.column("limits", "stock_locations"), [1, 1, 3, None])
        self.assertEqual(self.column("limits", "assistant_messages"), [50, 300, 1000, None])
        self.assertEqual(self.column("limits", "banners"), [1, 2, 5, None])
        self.assertEqual(self.column("limits", "featured_products"), [0, 3, 6, None])
        self.assertEqual(self.column("limits", "testimonials"), [0, 0, 3, None])
        self.assertEqual(len(self.plans[1]["limits"]["storefront_templates"]), 3)
        self.assertEqual(self.plans[0]["limits"]["storefront_templates"], ["MINIMAL"])

    def test_features(self):
        self.assertEqual(self.column("features", "pos"), [False, True, True, True])
        self.assertEqual(self.column("features", "clients_page"), [False, True, True, True])
        self.assertEqual(self.column("features", "invoicing"), [False, True, True, True])
        self.assertEqual(self.column("features", "expenses"), [False, False, True, True])
        self.assertEqual(self.column("features", "wave_only"), [True, False, False, False])
        self.assertEqual(self.column("features", "priority_support"), [False, False, False, True])
        for plan in self.plans:
            for key in REMOVED_FEATURES:
                self.assertNotIn(key, plan["features"], f"{plan['code']} annonce encore {key}")

    def test_trial(self):
        self.assertEqual(set(self.column("trial_plan")), {"DALINCOR"})
        self.assertEqual(set(self.column("trial_days")), {30})

    def test_audience_highlights_comparison(self):
        for plan in self.plans:
            self.assertTrue(plan["audience"])
            self.assertTrue(4 <= len(plan["highlights"]) <= 5, plan["code"])
            self.assertFalse(any(h.startswith("Tout ") for h in plan["highlights"]), plan["code"])
        labels = [[row["label"] for row in plan["comparison"]] for plan in self.plans]
        self.assertTrue(all(lbl == labels[0] for lbl in labels))
        self.assertGreaterEqual(len(labels[0]), 10)

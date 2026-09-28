"""Subscription packages for vendors.

Kept as an in-code config (not DB rows) for now: limits and prices change
rarely and a redeploy is acceptable. If admins later need to edit prices
live, promote this to a `Plan` model with the same shape.

`None` in `limits` means "unlimited".
"""

from django.db import models


class VendorPlan(models.TextChoices):
    DIANKH_BI = "DIANKH_BI", "Jànq-bi"
    LINGUERE = "LINGUERE", "Lingeer"
    DALINCOR = "DALINCOR", "Dalincor"
    WURUS = "WURUS", "Wurus"


class SubscriptionStatus(models.TextChoices):
    TRIALING = "TRIALING", "Période d'essai"
    ACTIVE = "ACTIVE", "Actif"
    PAST_DUE = "PAST_DUE", "Paiement en retard"
    CANCELED = "CANCELED", "Annulé"


TRIAL_DAYS = 7

# Ordered entry → recommended → top. The frontend selection screen renders
# them in this order.
PLANS = {
    VendorPlan.DIANKH_BI: {
        "code": VendorPlan.DIANKH_BI,
        "name": "Jànq-bi",
        "tagline": "Inscription unique, commission à la vente",
        "billing": "ONCE",
        "price_once": 9900,       # paid one time at signup, account never expires
        "price_month": None,
        "price_year": None,
        "annual_months_billed": None,
        "recommended": False,
        "accent": "rose",
        "trial_days": 0,          # no trial — pay the 9 900 to go live
        "commission_rate": 6,     # Zayan takes 6% of every registered sale
        "limits": {
            "products": 60,
            "staff_seats": 2,
            "storefront_templates": ["MINIMAL"],
            "banners": 1,
            "testimonials": 0,
            "featured_products": 0,
            "stock_locations": 1,
            "delivery_zones": None,
        },
        "features": {
            "analytics": "basic",
            "pos": False,
            "pos_only": False,
            "clients_page": False,  # no Clients page on this plan
            "wave_only": True,      # buyers can only pay by Wave — no cash on delivery
            "advanced_analytics": False,
            "export": False,
            "custom_domain": False,
            "marketplace_boost": False,
        },
        "support": "WhatsApp",
        "highlights": [
            "9 900 F une seule fois — pas d'abonnement mensuel",
            "Commission de 6% par vente enregistrée",
            "Boutique en ligne + livraison Zayan",
            "Paiement Wave uniquement",
            "60 produits",
        ],
    },
    VendorPlan.LINGUERE: {
        "code": VendorPlan.LINGUERE,
        "name": "Lingeer",
        "tagline": "Pour se lancer en ligne",
        "billing": "RECURRING",
        "price_once": None,
        "price_month": 7500,
        "price_year": None,  # mensuel uniquement
        "annual_months_billed": None,
        "recommended": False,
        "accent": "rose",
        "trial_days": TRIAL_DAYS,
        "commission_rate": 0,
        "limits": {
            "products": 25,
            "staff_seats": 0,
            "storefront_templates": ["MINIMAL"],
            "banners": 1,
            "testimonials": 0,
            "featured_products": 0,
            "stock_locations": 1,
            "delivery_zones": 1,
        },
        "features": {
            "analytics": "basic",
            "pos": True,
            "clients_page": True,
            "wave_only": False,
            "advanced_analytics": False,
            "export": False,
            "custom_domain": False,
            "marketplace_boost": False,
        },
        "support": "Communauté",
        "highlights": [
            "Jusqu'à 25 produits",
            "Boutique en ligne personnalisée",
            "Gestion des commandes",
            "Suivi des commandes via WhatsApp",
            "Paiement via Wave",
            "Caisse / point de vente",
            "Suivi des ventes",
            "Tableau de bord",
            "Gestion des livraisons",
            "Support communautaire",
        ],
    },
    VendorPlan.DALINCOR: {
        "code": VendorPlan.DALINCOR,
        "name": "Dalincor",
        "tagline": "Pour une boutique qui tourne",
        "billing": "RECURRING",
        "price_once": None,
        "price_month": 12500,
        "price_year": 125000,   # 10 mois
        "annual_months_billed": 10,
        "recommended": True,
        "accent": "rose",
        "trial_days": TRIAL_DAYS,
        "commission_rate": 0,
        "limits": {
            "products": 150,
            "staff_seats": 3,
            "storefront_templates": ["MINIMAL", "SPLIT", "EDITORIAL", "COSMIKA", "PANORAMA", "VITRINE"],
            "banners": 5,
            "testimonials": 3,
            "featured_products": 6,
            "stock_locations": 3,
            "delivery_zones": None,
        },
        "features": {
            "analytics": "full",
            "pos": True,
            "clients_page": True,
            "wave_only": False,
            "advanced_analytics": False,
            "export": False,
            "custom_domain": False,
            "marketplace_boost": False,
        },
        "support": "Communauté",
        "highlights": [
            "Jusqu'à 150 produits",
            "3 membres d'équipe avec permissions",
            "6 modèles de boutique + 5 bannières",
            "6 produits mis en avant",
            "Tableau de bord complet + rapports d'inventaire",
            "Caisse / point de vente",
            "Gestion des stocks",
            "Gestion des livraisons",
            "Gestion des ressources humaines",
            "Support communautaire",
        ],
    },
    VendorPlan.WURUS: {
        "code": VendorPlan.WURUS,
        "name": "Wurus",
        "tagline": "Pour une marque établie",
        "billing": "RECURRING",
        "price_once": None,
        "price_month": 17500,
        "price_year": 192500,   # 11 mois
        "annual_months_billed": 11,
        "recommended": False,
        "accent": "gold",
        "trial_days": TRIAL_DAYS,
        "commission_rate": 0,
        "limits": {
            "products": None,
            "staff_seats": 10,
            "storefront_templates": ["MINIMAL", "SPLIT", "EDITORIAL", "COSMIKA", "PANORAMA", "VITRINE"],
            "banners": None,
            "testimonials": None,
            "featured_products": None,
            "stock_locations": None,
            "delivery_zones": None,
        },
        "features": {
            "analytics": "full",
            "pos": True,
            "clients_page": True,
            "wave_only": False,
            "advanced_analytics": True,
            "export": True,
            "custom_domain": True,
            "marketplace_boost": True,
        },
        "support": "WhatsApp prioritaire + accompagnement",
        "highlights": [
            "Produits illimités",
            "Jusqu'à 10 membres d'équipe",
            "Tout Dalincor, plus :",
            "URL de boutique personnalisée",
            "Mise en avant sur l'accueil et les catégories",
            "Analytics avancées + export",
            "Emplacements de stock illimités",
            "Gestion des livraisons",
            "Gestion des dépenses",
            "Support WhatsApp prioritaire + accompagnement",
        ],
    },
}


def plan_config(plan_code: str) -> dict:
    """Config for a plan code, falling back to the entry plan for anything
    unrecognised (defensive — an old row, a bad import)."""
    return PLANS.get(plan_code, PLANS[VendorPlan.LINGUERE])


def plan_limit(plan_code: str, key: str):
    """A single limit. Returns None for 'unlimited'."""
    return plan_config(plan_code)["limits"].get(key)


def plan_has_feature(plan_code: str, key: str) -> bool:
    return bool(plan_config(plan_code)["features"].get(key))


def plan_price(plan_code: str, billing_period: str):
    """Whole-FCFA price for a plan + period. Returns None if that period isn't
    offered (e.g. La Linguère has no annual, recurring plans have no ONCE)."""
    cfg = plan_config(plan_code)
    if billing_period == "ONCE":
        return cfg.get("price_once")
    if billing_period == "YEAR":
        return cfg["price_year"]
    return cfg["price_month"]


def plan_billing(plan_code: str) -> str:
    """'ONCE' for a one-time-inscription plan, 'RECURRING' otherwise."""
    return plan_config(plan_code).get("billing", "RECURRING")


def plan_commission_rate(plan_code: str):
    """Commission % Zayan keeps on each sale for this plan (0 for the
    subscription plans, 6 for Diankh Bi)."""
    return plan_config(plan_code).get("commission_rate", 0)


# Rank among the *recurring* plans only, lowest to highest — used to decide
# whether a requested plan is a genuine upgrade. Diankh Bi is deliberately
# excluded: it's a one-time-fee + per-sale-commission model, not a tier on
# this ladder, so switching to/from it isn't a same-day self-serve "upgrade".
RECURRING_PLAN_RANK = {
    VendorPlan.LINGUERE: 1,
    VendorPlan.DALINCOR: 2,
    VendorPlan.WURUS: 3,
}


def is_recurring_upgrade(current_plan: str, target_plan: str) -> bool:
    """True only if both plans are on the recurring ladder and target is
    strictly higher than current."""
    current_rank = RECURRING_PLAN_RANK.get(current_plan)
    target_rank = RECURRING_PLAN_RANK.get(target_plan)
    if current_rank is None or target_rank is None:
        return False
    return target_rank > current_rank


def public_plans() -> list[dict]:
    """Shape served at GET /api/plans/ for the selection screen."""
    return [
        {
            "code": p["code"],
            "name": p["name"],
            "tagline": p["tagline"],
            "billing": p.get("billing", "RECURRING"),
            "price_once": p.get("price_once"),
            "price_month": p["price_month"],
            "price_year": p["price_year"],
            "annual_months_billed": p["annual_months_billed"],
            "commission_rate": p["commission_rate"],
            "recommended": p["recommended"],
            "accent": p["accent"],
            "trial_days": p["trial_days"],
            "support": p["support"],
            "highlights": p["highlights"],
            "limits": p["limits"],
            "features": p["features"],
        }
        for p in PLANS.values()
    ]

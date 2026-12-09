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


# Nouvelle grille des offres (spec 2026-12-05-grille-offres-design.md, §3).
# Une offre par étape de la vie d'une boutique ; chaque limite est un vrai
# motif de monter d'offre (C2 les fait respecter).
TRIAL_PLAN = VendorPlan.DALINCOR  # toute nouvelle boutique commence par cet essai
TRIAL_DAYS = 30
FREE_PLAN = VendorPlan.DIANKH_BI  # sans paiement : fin d'essai, abonnement non renouvelé

ALL_THEMES = ["KARITE", "BISSAP", "SALOUM", "TERANGA", "THIOURAYE"]
THEME_LABELS = {"KARITE": "Karité", "BISSAP": "Bissap", "SALOUM": "Saloum", "TERANGA": "Teranga", "THIOURAYE": "Thiouraye"}

# Ordered entry → recommended → top. The frontend selection screen renders
# them in this order.
PLANS = {
    VendorPlan.DIANKH_BI: {
        "code": VendorPlan.DIANKH_BI,
        "name": "Jànq-bi",
        "audience": "Je vends en ligne",
        "tagline": "Pour lancer votre boutique en ligne.",
        "billing": "FREE",          # never paid, never expires
        "price_month": 0,
        "price_year": None,
        "annual_months_billed": None,
        "recommended": False,
        "accent": "rose",
        "commission_rate": 5,       # % of each online sale, withheld from the Wave payout
        "limits": {
            "products": 30,
            "staff_seats": 0,
            "storefront_themes": ["KARITE", "TERANGA"],
            "banners": 1,
            "testimonials": 0,
            "featured_products": 0,
            "stock_locations": 1,
            "delivery_zones": None,
            "assistant_messages": 50,
        },
        "features": {
            "pos": False,
            "pos_only": False,
            "clients_page": False,
            "invoicing": False,
            "expenses": False,
            "wave_only": True,      # buyers can only pay by Wave — the commission is withheld from it
            "priority_support": False,
        },
        "support": "WhatsApp",
        "highlights": [
            "30 produits",
            "Site de boutique et marketplace",
            "Paiement Wave",
            "Assistant WhatsApp : 50 messages par mois",
        ],
    },
    VendorPlan.LINGUERE: {
        "code": VendorPlan.LINGUERE,
        "name": "Lingeer",
        "audience": "J’ai une boutique",
        "tagline": "Pour vendre en ligne et en boutique.",
        "billing": "RECURRING",
        "price_month": 7500,
        "price_year": 75000,        # 10 mois
        "annual_months_billed": 10,
        "recommended": False,
        "accent": "rose",
        "commission_rate": 0,
        "limits": {
            "products": 150,
            "staff_seats": 1,
            "storefront_themes": ["KARITE", "BISSAP", "TERANGA", "THIOURAYE"],
            "banners": 2,
            "testimonials": 0,
            "featured_products": 3,
            "stock_locations": 1,
            "delivery_zones": None,
            "assistant_messages": 300,
        },
        "features": {
            "pos": True,
            "pos_only": False,
            "clients_page": True,
            "invoicing": True,
            "expenses": False,
            "wave_only": False,
            "priority_support": False,
        },
        "support": "WhatsApp",
        "highlights": [
            "Caisse pour votre boutique",
            "150 produits",
            "Clients, factures et devis",
            "1 employé",
            "Assistant WhatsApp : 300 messages par mois",
        ],
    },
    VendorPlan.DALINCOR: {
        "code": VendorPlan.DALINCOR,
        "name": "Dalincor",
        "audience": "Je grandis avec une équipe",
        "tagline": "Pour grandir avec une équipe.",
        "billing": "RECURRING",
        "price_month": 12500,
        "price_year": 125000,       # 10 mois
        "annual_months_billed": 10,
        "recommended": True,
        "accent": "rose",
        "commission_rate": 0,
        "limits": {
            "products": 500,
            "staff_seats": 3,
            "storefront_themes": ALL_THEMES,
            "banners": 5,
            "testimonials": 3,
            "featured_products": 6,
            "stock_locations": 3,
            "delivery_zones": None,
            "assistant_messages": 1000,
        },
        "features": {
            "pos": True,
            "pos_only": False,
            "clients_page": True,
            "invoicing": True,
            "expenses": True,
            "wave_only": False,
            "priority_support": False,
        },
        "support": "WhatsApp",
        "highlights": [
            "3 employés avec permissions",
            "500 produits",
            "3 emplacements de stock",
            "Dépenses et bénéfice",
            "5 thèmes de site",
        ],
    },
    VendorPlan.WURUS: {
        "code": VendorPlan.WURUS,
        "name": "Wurus",
        "audience": "J’ai plusieurs points de vente",
        "tagline": "Pour les commerces à plusieurs points de vente.",
        "billing": "RECURRING",
        "price_month": 17500,
        "price_year": 175000,       # 10 mois
        "annual_months_billed": 10,
        "recommended": False,
        "accent": "gold",
        "commission_rate": 0,
        "limits": {
            "products": None,
            "staff_seats": 10,
            "storefront_themes": ALL_THEMES,
            "banners": None,
            "testimonials": None,
            "featured_products": None,
            "stock_locations": None,
            "delivery_zones": None,
            "assistant_messages": None,
        },
        "features": {
            "pos": True,
            "pos_only": False,
            "clients_page": True,
            "invoicing": True,
            "expenses": True,
            "wave_only": False,
            "priority_support": True,
        },
        "support": "WhatsApp prioritaire + mise en place accompagnée",
        "highlights": [
            "10 employés",
            "Produits et emplacements illimités",
            "Assistant WhatsApp illimité",
            "Assistance prioritaire",
            "Mise en place accompagnée",
        ],
    },
}


def _fcfa(amount: int) -> str:
    """7500 → « 7 500 FCFA » (espace fine insécable, comme l'interface)."""
    return f"{amount:,}".replace(",", " ") + " FCFA"


def _count(value, one: str, many: str, unlimited: str, none: str = "—") -> str:
    if value is None:
        return unlimited
    if value == 0:
        return none
    return f"{value} {one if value == 1 else many}".strip()


def _yes(flag: bool) -> str:
    return "Oui" if flag else "—"


def plan_comparison(cfg: dict) -> list[dict]:
    """Lignes du tableau comparatif (mêmes libellés, même ordre pour chaque
    offre), tirées des prix, limites et fonctions : aucune valeur en double."""
    limits, features = cfg["limits"], cfg["features"]
    themes = len(limits["storefront_themes"])
    staff = limits["staff_seats"]
    rows = [
        ("Pour qui", cfg["audience"]),
        ("Prix", "Gratuit" if cfg["billing"] == "FREE" else f"{_fcfa(cfg['price_month'])} / mois"),
        ("À l’année", f"{_fcfa(cfg['price_year'])} (2 mois offerts)" if cfg["price_year"] else "—"),
        ("Commission", f"{cfg['commission_rate']} % des ventes en ligne" if cfg["commission_rate"] else "Aucune"),
        ("Produits", _count(limits["products"], "", "", "Illimités")),
        ("Site de boutique", _count(themes, "thème", "thèmes", "")),
        ("Marketplace Zayan", "Oui"),
        ("Paiement des clientes", "Wave" if features["wave_only"] else "Wave ou à la livraison"),
        ("Caisse", _yes(features["pos"])),
        ("Clients, factures et devis", _yes(features["clients_page"] and features["invoicing"])),
        ("Dépenses et bénéfice", _yes(features["expenses"])),
        ("Équipe", "Vous seule" if staff == 0 else
            f"{staff} employé{'s' if staff > 1 else ''}{' + permissions' if staff > 1 else ''}"),
        ("Emplacements de stock", _count(limits["stock_locations"], "", "", "Illimités")),
        ("Bannières", _count(limits["banners"], "", "", "Illimitées")),
        ("Produits mis en avant", _count(limits["featured_products"], "", "", "Illimités")),
        ("Témoignages", _count(limits["testimonials"], "", "", "Illimités")),
        ("Assistant WhatsApp", "Illimité" if limits["assistant_messages"] is None else
            f"{limits['assistant_messages']:,}".replace(",", " ") + " messages / mois"),
        ("Alertes de stock bas", "Oui"),
        ("Export CSV", "Oui"),
        ("Assistance", "Prioritaire + mise en place accompagnée" if features["priority_support"] else "WhatsApp"),
    ]
    return [{"label": label, "value": value} for label, value in rows]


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
    offered (Jànq-bi has no annual price) and 0 for the free plan."""
    cfg = plan_config(plan_code)
    if billing_period == "YEAR":
        return cfg["price_year"]
    return cfg["price_month"]


def plan_billing(plan_code: str) -> str:
    """'FREE' for Jànq-bi (never paid), 'RECURRING' otherwise."""
    return plan_config(plan_code).get("billing", "RECURRING")


def plan_commission_rate(plan_code: str):
    """Commission % Zayan keeps on each online sale for this plan (0 for the
    subscription plans, 5 for Jànq-bi)."""
    return plan_config(plan_code).get("commission_rate", 0)


# Rank among the *recurring* plans only, lowest to highest — used to decide
# whether a requested plan is a genuine upgrade. Jànq-bi (the free plan) is
# not on this ladder: from it, as during the trial, a shop picks any paid
# plan (see subscription_request_upgrade).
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
            "audience": p["audience"],
            "tagline": p["tagline"],
            "billing": p["billing"],
            "price_month": p["price_month"],
            "price_year": p["price_year"],
            "annual_months_billed": p["annual_months_billed"],
            "commission_rate": p["commission_rate"],
            "recommended": p["recommended"],
            "accent": p["accent"],
            "trial_plan": TRIAL_PLAN,
            "trial_days": TRIAL_DAYS,
            "support": p["support"],
            "highlights": p["highlights"],
            "limits": p["limits"],
            "features": p["features"],
            "comparison": plan_comparison(p),
        }
        for p in PLANS.values()
    ]

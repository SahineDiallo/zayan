"""Ce que l'offre d'une boutique lui donne (sous-projet C2).

Une seule source de règles, lue dans vendors/plans.py : chaque point d'entrée
qui crée ou écrit appelle require_feature, check_limit ou check_theme avant
d'agir. Un refus est une erreur 403 au format unique `plan_limit` (spec C2 §4),
que l'espace transforme en message de montée d'offre. La lecture n'est jamais
contrôlée : rien de ce qu'une boutique a créé ne disparaît.
"""
from rest_framework import status
from rest_framework.exceptions import APIException

from vendors.plans import ALL_THEMES, PLANS, THEME_LABELS, plan_config

# Ordre de montée : Jànq-bi, Lingeer, Dalincor, Wurus (ordre de PLANS).
PLAN_ORDER = list(PLANS.keys())

FEATURE_PHRASES = {
    "pos": "La caisse est incluse",
    "clients_page": "La page Clients est incluse",
    "invoicing": "La facturation est incluse",
    "expenses": "Le suivi des dépenses est inclus",
}

# Clé de limite -> (pluriel, tournure quand la limite est 0).
LIMIT_NOUNS = {
    "products": ("produits", "aucun produit"),
    "staff_seats": ("employés", "aucun employé"),
    "stock_locations": ("emplacements de stock", "aucun emplacement de stock"),
    "banners": ("bannières", "aucune bannière"),
    "featured_products": ("produits mis en avant", "aucun produit mis en avant"),
    "testimonials": ("témoignages", "aucun témoignage"),
}


def required_plan(key, needed=None):
    """La plus petite offre qui contient la fonction `key`, ou dont la limite
    `key` est illimitée ou au moins égale à `needed` (1 par défaut). None si
    aucune offre ne convient."""
    for code in PLAN_ORDER:
        cfg = PLANS[code]
        if key in cfg["features"]:
            if cfg["features"][key]:
                return code
        elif key in cfg["limits"]:
            limit = cfg["limits"][key]
            if limit is None or limit >= (1 if needed is None else needed):
                return code
    return None


class PlanLimitReached(APIException):
    """403 `plan_limit` : l'offre de la boutique ne permet pas l'action."""

    status_code = status.HTTP_403_FORBIDDEN
    default_code = "plan_limit"

    def __init__(self, *, detail, kind, key, limit=None, used=None, plan=None):
        super().__init__(detail=detail, code="plan_limit")
        target = plan_config(plan) if plan else None
        # Corps brut (et non les ErrorDetail de DRF) : les nombres restent des nombres.
        self.detail = {
            "code": "plan_limit",
            "detail": detail,
            "kind": kind,
            "key": key,
            "limit": limit,
            "used": used,
            "required_plan": plan,
            "required_plan_name": target["name"] if target else None,
            "required_plan_price_month": target["price_month"] if target else None,
        }

    @classmethod
    def for_feature(cls, vendor, key):
        plan = required_plan(key)
        where = f" dans {plan_config(plan)['name']}" if plan else ""
        return cls(detail=f"{FEATURE_PHRASES[key]}{where}.", kind="feature", key=key, plan=plan)

    @classmethod
    def for_limit(cls, vendor, key, limit, used, adding=1):
        name = plan_config(vendor.plan)["name"]
        plural, zero = LIMIT_NOUNS[key]
        if limit == 0:
            detail = f"Votre offre {name} ne comprend {zero}."
        else:
            # « aucun produit » donne le singulier : « permet 1 produit ».
            noun = zero.split(" ", 1)[1] if limit == 1 else plural
            detail = f"Votre offre {name} permet {limit} {noun}."
        return cls(detail=detail, kind="limit", key=key, limit=limit, used=used,
                   plan=required_plan(key, used + adding))


def require_feature(vendor, key):
    """Refuse si l'offre de la boutique n'a pas la fonction `key`."""
    if not plan_config(vendor.plan)["features"].get(key):
        raise PlanLimitReached.for_feature(vendor, key)


def check_limit(vendor, key, used, adding=1):
    """Refuse si ajouter `adding` éléments à `used` dépasse la limite `key`
    (None = illimité)."""
    limit = plan_config(vendor.plan)["limits"].get(key)
    if limit is not None and used + adding > limit:
        raise PlanLimitReached.for_limit(vendor, key, limit, used, adding)


def check_theme(vendor, theme):
    """Refuse un thème de site que l'offre ne contient pas."""
    allowed = plan_config(vendor.plan)["limits"].get("storefront_themes")
    if allowed is None or theme in allowed:
        return
    plan = next((code for code in PLAN_ORDER
                 if theme in (PLANS[code]["limits"].get("storefront_themes") or [])), None)
    where = f" dans {plan_config(plan)['name']}" if plan else ""
    raise PlanLimitReached(detail=f"Le thème {THEME_LABELS.get(theme, theme)} est inclus{where}.", kind="feature",
                           key="storefront_themes", plan=plan)


def effective_theme(vendor, theme):
    """Le thème affiché : celui choisi s'il est dans l'offre, sinon le premier
    thème de l'offre (rien ne disparaît : le choix revient à la remontée)."""
    allowed = plan_config(vendor.plan)["limits"].get("storefront_themes") or ALL_THEMES
    return theme if theme in allowed else allowed[0]


COUNTED = ("products", "staff_seats", "stock_locations", "assistant_messages")


def used_count(vendor, key):
    """Nombre d'éléments déjà utilisés pour une limite comptée."""
    from catalog.models import Location, Product
    from vendors.models import VendorStaffRole

    if key == "products":
        return Product.objects.filter(vendor=vendor, is_archived=False).count()
    if key == "staff_seats":
        return vendor.staff.exclude(role=VendorStaffRole.OWNER).filter(suspended_at__isnull=True).count()
    if key == "stock_locations":
        # Un lieu (boutique, dépôt) = un emplacement de premier niveau ; les
        # étagères et rangées rangées dedans ne comptent pas.
        return Location.objects.filter(vendor=vendor, parent__isnull=True).count()
    if key == "assistant_messages":
        from vendors.services.assistant_quota import month_usage

        return month_usage(vendor)
    raise KeyError(key)


def usage(vendor):
    """Usage et limite de chaque élément compté, pour l'espace (plan_usage)."""
    limits = plan_config(vendor.plan)["limits"]
    return {key: {"used": used_count(vendor, key), "limit": limits.get(key)} for key in COUNTED}


# Aperçu d'une descente : ce qui dépassera avec l'offre visée.
PREVIEW_LABELS = {"staff_seats": "Employés", "products": "Produits", "stock_locations": "Emplacements de stock"}
LOST_FEATURES = {
    "pos": ("Caisse", "plus de nouvelle vente"),
    "clients_page": ("Page Clients", "lecture seule"),
    "invoicing": ("Factures et devis", "lecture seule"),
    "expenses": ("Dépenses", "lecture seule"),
}


def downgrade_preview(vendor, target_plan):
    """Liste ce qui dépassera si la boutique passe à `target_plan`."""
    target = plan_config(target_plan)
    items = []
    for key, label in PREVIEW_LABELS.items():
        used = used_count(vendor, key)
        limit = target["limits"].get(key)
        if limit is None or used <= limit:
            continue
        if key == "staff_seats":
            over = used - limit
            seats = "place" if limit <= 1 else "places"
            who = "1 sera suspendu" if over == 1 else f"{over} seront suspendus"
            effect = f"{used} pour {limit} {seats}, {who}"
        else:
            effect = f"{used} pour {limit}, vous ne pourrez plus en ajouter"
        items.append({"key": key, "label": label, "used": used, "limit": limit, "effect": effect})
    current = plan_config(vendor.plan)["features"]
    for key, (label, effect) in LOST_FEATURES.items():
        if current.get(key) and not target["features"].get(key):
            items.append({"key": key, "label": label, "used": None, "limit": None, "effect": effect})
    return {"plan": target_plan, "plan_name": target["name"], "items": items}

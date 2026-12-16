"""Inscription et premiers pas des boutiques (spec D2 §3 et §4)."""

# Ce que vend la boutique (étape 2 de l'assistant), dans l'ordre d'affichage.
SELLS_KEYS = ("soins", "cheveux", "naturel", "maquillage", "mode", "parfums", "bijoux", "epicerie", "autre")

# Mot de chaque réponse dans le texte d'accueil ; « autre » n'en a pas.
SELLS_WORDS = {
    "soins": "soins",
    "cheveux": "produits capillaires",
    "naturel": "produits naturels",
    "maquillage": "maquillage",
    "mode": "mode",
    "parfums": "parfums",
    "bijoux": "bijoux",
    "epicerie": "épicerie bio",
}

# Familles de produits précochées à l'inscription (Paramètres > Catégories de
# vos produits), par nom de catégorie racine. « autre » n'en a pas : la
# boutique voit alors toutes les familles.
SELLS_FAMILIES = {
    "soins": ("Soins du visage", "Soins du corps", "Hygiène & Bain"),
    "cheveux": ("Cheveux",),
    "naturel": ("Huiles & Produits naturels",),
    "maquillage": ("Maquillage", "Accessoires beauté & Coffrets"),
    "mode": ("Mode et vêtements", "Tenues africaines"),
    "parfums": ("Parfums & Fragrances",),
    "bijoux": ("Bijoux et accessoires",),
    "epicerie": ("Épicerie bio et naturelle",),
}


def families_for_sells(sells):
    """Familles (catégories racines) à précocher ; aucune si « autre » est choisi."""
    from catalog.models import Category

    sells = sells or []
    if not sells or "autre" in sells:
        return Category.objects.none()
    names = {name for key in sells for name in SELLS_FAMILIES.get(key, ())}
    return Category.objects.filter(name__in=names, parent__isnull=True, is_active=True)


# --- Premiers pas (spec D2 §4) ----------------------------------------------

STEP_KEYS = ("logo", "product", "delivery", "site", "share")


def _steps(vendor, onboarding):
    from catalog.models import Product
    from storefront.models import StorefrontPage

    done = {
        "logo": bool(vendor.logo),
        "product": Product.objects.filter(vendor=vendor).exists(),
        "delivery": vendor.delivery_zones.exists(),
        # La publication faite à la création n'a pas d'auteur : seule celle du marchand compte.
        "site": StorefrontPage.objects.filter(vendor=vendor, published_by__isnull=False).exists(),
        "share": bool(onboarding and onboarding.shared_at),
    }
    return [{"key": key, "done": done[key]} for key in STEP_KEYS]


def onboarding_state(vendor, user):
    """État de la carte des premiers pas pour `user`. Quand les cinq étapes sont
    faites, la carte est marquée terminée à cette lecture : `just_completed`
    vaut vrai cette fois-là seulement, puis la carte ne s'affiche plus."""
    from django.utils import timezone

    from .models import VendorOnboarding, VendorStaffRole

    onboarding = VendorOnboarding.objects.filter(vendor=vendor).first()
    is_owner = vendor.staff.filter(user=user, role=VendorStaffRole.OWNER).exists()
    steps = _steps(vendor, onboarding)
    done = sum(step["done"] for step in steps)
    visible = bool(onboarding and is_owner and onboarding.completed_at is None)
    just_completed = False
    if visible and done == len(steps):
        just_completed = VendorOnboarding.objects.filter(
            pk=onboarding.pk, completed_at__isnull=True,
        ).update(completed_at=timezone.now()) == 1
        visible = just_completed
    return {
        "visible": visible,
        "collapsed": bool(onboarding and onboarding.collapsed),
        "just_completed": just_completed,
        "steps": steps,
        "done": done,
        "total": len(steps),
    }

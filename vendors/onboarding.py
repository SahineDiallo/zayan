"""Inscription et premiers pas des boutiques (spec D2 §3 et §4)."""

# Ce que vend la boutique (étape 2 de l'assistant), dans l'ordre d'affichage.
SELLS_KEYS = ("soins", "cheveux", "naturel", "maquillage", "mode", "parfums", "bijoux", "autre")

# Mot de chaque réponse dans le texte d'accueil ; « autre » n'en a pas.
SELLS_WORDS = {
    "soins": "soins",
    "cheveux": "produits capillaires",
    "naturel": "produits naturels",
    "maquillage": "maquillage",
    "mode": "mode",
    "parfums": "parfums",
    "bijoux": "bijoux",
}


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

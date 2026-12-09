"""Le document d'un accueil : vérification, accueil de départ et compte des
changements non publiés.

Forme du document (spec §6) :
    {"schema": 1, "theme": "KARITE", "brand_color": "#2F5D50", "fonts": 1,
     "site": {"announcement": {...}, "menu": [...], "footer": {...}},
     "sections": [{"id": "<uuid>", "type": "hero", "hidden": false, "settings": {...}}]}
"""

import copy
import uuid

from django.db.models import Count
from rest_framework import serializers
from rest_framework.exceptions import ErrorDetail

from catalog.models import Product
from vendors.entitlements import check_limit
from vendors.plans import plan_config

from .sections import PAGE_PATHS, SECTION_SERIALIZERS, SiteSerializer

THEMES = ("KARITE", "BISSAP", "SALOUM", "TERANGA", "THIOURAYE")
SECTION_TYPES = tuple(SECTION_SERIALIZERS)
MAX_SECTIONS = 20
DEFAULT_BRAND_COLOR = "#9B0762"
SCHEMA = 1


class InvalidDocument(Exception):
    """Document refusé ; `errors` associe un chemin (« sections[2].settings.title »)
    à un message."""

    def __init__(self, errors):
        super().__init__("Document invalide")
        self.errors = errors


class DocumentSerializer(serializers.Serializer):
    schema = serializers.ChoiceField(choices=(SCHEMA,))
    theme = serializers.ChoiceField(choices=THEMES)
    brand_color = serializers.RegexField(
        r"^#[0-9A-Fa-f]{6}$", error_messages={"invalid": "Couleur attendue au format #RRGGBB."},
    )
    fonts = serializers.ChoiceField(choices=(1, 2, 3))
    site = SiteSerializer()
    sections = serializers.ListField(child=serializers.DictField(), max_length=MAX_SECTIONS)


class SectionSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    type = serializers.ChoiceField(choices=SECTION_TYPES)
    hidden = serializers.BooleanField(default=False)
    settings = serializers.DictField()


def flatten_errors(detail, prefix=""):
    """Erreurs DRF imbriquées → {chemin: premier message}."""
    out = {}
    if isinstance(detail, dict):
        for key, value in detail.items():
            if key == "non_field_errors":
                path = prefix or "document"
            elif isinstance(key, int):
                path = f"{prefix}[{key}]"
            else:
                path = f"{prefix}.{key}" if prefix else str(key)
            out.update(flatten_errors(value, path))
    elif isinstance(detail, list):
        if detail and all(isinstance(item, (str, ErrorDetail)) for item in detail):
            out[prefix] = str(detail[0])
        else:
            for index, item in enumerate(detail):
                if item:
                    out.update(flatten_errors(item, f"{prefix}[{index}]"))
    else:
        out[prefix] = str(detail)
    return out


def _run(serializer_class, data, vendor, prefix=""):
    serializer = serializer_class(data=data, context={"vendor": vendor})
    if serializer.is_valid():
        return serializer.data, {}
    return None, flatten_errors(serializer.errors, prefix)


def validate_document(vendor, data):
    """Renvoie le document normalisé ou lève InvalidDocument ; lève
    PlanLimitReached quand les bannières, les produits choisis ou les
    témoignages dépassent l'offre (règle R1)."""
    if not isinstance(data, dict):
        raise InvalidDocument({"document": "Document attendu."})
    top, errors = _run(DocumentSerializer, data, vendor)
    if errors:
        raise InvalidDocument(errors)

    sections, seen = [], set()
    for index, raw in enumerate(top["sections"]):
        path = f"sections[{index}]"
        base, section_errors = _run(SectionSerializer, raw, vendor, path)
        if section_errors:
            errors.update(section_errors)
            continue
        if base["id"] in seen:
            errors[f"{path}.id"] = "Deux sections portent le même identifiant."
            continue
        seen.add(base["id"])
        settings, settings_errors = _run(
            SECTION_SERIALIZERS[base["type"]], base["settings"], vendor, f"{path}.settings",
        )
        if settings_errors:
            errors.update(settings_errors)
            continue
        sections.append({**base, "settings": settings})
    if errors:
        raise InvalidDocument(errors)

    slides = sum(len(s["settings"]["slides"]) for s in sections if s["type"] == "hero")
    if slides:
        check_limit(vendor, "banners", used=0, adding=slides)
    picked = sum(len(s["settings"]["products"]) for s in sections if s["type"] == "products")
    if picked:
        check_limit(vendor, "featured_products", used=0, adding=picked)
    quotes = sum(len(s["settings"]["items"]) for s in sections if s["type"] == "testimonials")
    if quotes:
        check_limit(vendor, "testimonials", used=0, adding=quotes)

    return {**top, "sections": sections}


# --- Accueil de départ -------------------------------------------------------

def plan_themes(vendor):
    """Thèmes de l'offre de la boutique, le premier étant celui par défaut."""
    return list(plan_config(vendor.plan)["limits"].get("storefront_themes") or THEMES[:1])


def _shorten(value, limit):
    value = " ".join((value or "").split())
    if len(value) <= limit:
        return value
    cut = value[: limit - 1].rsplit(" ", 1)[0].rstrip(" ,;:.")
    return f"{cut}…"


def default_site():
    return {
        "announcement": {"enabled": False, "text": "", "link": None},
        "menu": [
            {"label": label, "link": {"kind": "page", "value": path}}
            for label, path in zip(("Accueil", "Boutique", "À propos", "Contact"), PAGE_PATHS)
        ],
        "footer": {"text": "", "instagram": "", "tiktok": "", "facebook": "", "snapchat": ""},
    }


def _section(type_, settings):
    return {"id": str(uuid.uuid4()), "type": type_, "hidden": False, "settings": settings}


def starter_features(vendor):
    items = [
        {"icon": "paiement", "title": "Paiement Wave", "text": "Payez en toute sécurité depuis votre téléphone."},
        {"icon": "livraison", "title": "Commande suivie", "text": "Suivez votre commande en ligne, étape par étape."},
    ]
    if vendor.whatsapp_number or vendor.phone:
        items.append({"icon": "whatsapp", "title": "Conseil sur WhatsApp",
                      "text": "Une question ? Écrivez-nous, nous vous répondons."})
    return items


def sells_text(sells):
    """Texte de la bannière de départ d'après ce que vend la boutique (spec D2 §3.3)."""
    from vendors.onboarding import SELLS_KEYS, SELLS_WORDS

    words = [SELLS_WORDS[key] for key in SELLS_KEYS if key in sells and key in SELLS_WORDS]
    if not words:
        return "Découvrez notre sélection, à commander en ligne."
    listed = words[0] if len(words) == 1 else f"{', '.join(words[:-1])} et {words[-1]}"
    return f"{listed[0].upper()}{listed[1:]}, à commander en ligne."


def starter_document(vendor, theme=None, sells=None):
    """Accueil proposé à une boutique qui n'a encore rien composé (spec §9).
    Avec `sells` (assistant de création, spec D2), le texte de la bannière
    reprend ce que vend la boutique."""
    text = sells_text(sells) if sells is not None else vendor.description
    sections = [_section("hero", {"slides": [{
        "image": None,
        "title": _shorten(vendor.name, 80),
        "text": _shorten(text, 200),
        "button_label": "Découvrir la boutique",
        "button_link": {"kind": "page", "value": "/boutique"},
    }]})]
    categories = list(
        Product.objects.filter(vendor=vendor, is_active=True, is_archived=False, category__isnull=False)
        .values("category_id").annotate(n=Count("id")).order_by("-n").values_list("category_id", flat=True)[:4]
    )
    if len(categories) >= 2:
        sections.append(_section("categories", {
            "title": "Nos catégories",
            "items": [{"category": str(pk), "image": None, "label": ""} for pk in categories],
        }))
    sections.append(_section("new_arrivals", {"title": "Nouveautés", "count": 8}))
    sections.append(_section("features", {"title": "", "items": starter_features(vendor)}))
    return {
        "schema": SCHEMA,
        "theme": theme or plan_themes(vendor)[0],
        "brand_color": DEFAULT_BRAND_COLOR,
        "fonts": 1,
        "site": default_site(),
        "sections": sections,
    }


def create_starter_site(vendor, theme=None, sells=None):
    """Site d'une boutique qui vient d'être créée : l'accueil de départ, déjà
    publié. `published_by` reste vide : cette publication est celle de Zayan,
    pas celle du marchand (l'étape « Personnaliser votre site » le lit)."""
    from django.utils import timezone

    from .models import StorefrontPage

    document = starter_document(vendor, theme=theme, sells=sells)
    return StorefrontPage.objects.create(
        vendor=vendor, draft=document, published=copy.deepcopy(document), published_at=timezone.now(),
    )


# --- Changements non publiés -------------------------------------------------

def _lcs_length(a, b):
    previous = [0] * (len(b) + 1)
    for x in a:
        current = [0]
        for j, y in enumerate(b):
            current.append(previous[j] + 1 if x == y else max(previous[j + 1], current[j]))
        previous = current
    return previous[-1]


def count_changes(draft, published):
    """Nombre de changements entre le brouillon et la version publiée : un par
    réglage général différent, un par section ajoutée, retirée, modifiée ou
    déplacée. Rien de publié : toutes les sections, plus un."""
    if not published:
        return len(draft.get("sections", [])) + 1
    changes = sum(draft.get(key) != published.get(key) for key in ("theme", "brand_color", "fonts", "site"))
    before = {s["id"]: s for s in published.get("sections", [])}
    after = {s["id"]: s for s in draft.get("sections", [])}
    changes += len(after.keys() - before.keys()) + len(before.keys() - after.keys())
    modified = {pk for pk in after.keys() & before.keys() if after[pk] != before[pk]}
    changes += len(modified)
    order_before = [s["id"] for s in published.get("sections", []) if s["id"] in after]
    order_after = [s["id"] for s in draft.get("sections", []) if s["id"] in before]
    stable = [pk for pk in order_after if pk not in modified]
    kept = _lcs_length([pk for pk in order_before if pk not in modified], stable)
    changes += len(stable) - kept
    return changes

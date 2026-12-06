"""Reprise des six anciens modèles de site dans les trois thèmes (spec §10).

Écrit pour servir aussi bien à la migration (modèles historiques) qu'aux
tests (modèles réels) : les modèles sont passés en paramètres, et rien ici
n'interroge la base autrement qu'à travers eux."""

import uuid

from PIL import Image as Picture

from vendors.plans import plan_config

from .document import DEFAULT_BRAND_COLOR, SCHEMA, _shorten, default_site, plan_themes

LEGACY_THEME = {
    "MINIMAL": "SALOUM", "EDITORIAL": "SALOUM",
    "SPLIT": "BISSAP", "PANORAMA": "BISSAP",
    "COSMIKA": "KARITE", "VITRINE": "KARITE",
}
MAX_SLIDES = 5
MAX_PRODUCTS = 12
MAX_TESTIMONIALS = 8


def _cap(limit, ceiling):
    return ceiling if limit is None else min(limit, ceiling)


def _measure(field_file):
    """Taille de l'image, ou None si le fichier est absent ou illisible."""
    try:
        with field_file.open("rb") as file, Picture.open(file) as picture:
            return picture.size
    except Exception:
        return None


def _section(type_, settings):
    return {"id": str(uuid.uuid4()), "type": type_, "hidden": False, "settings": settings}


def legacy_document(vendor, *, Banner, Testimonial, Image):
    """Document repris de l'ancien modèle de la boutique ; crée au passage les
    images de la médiathèque, qui pointent vers les fichiers existants."""
    limits = plan_config(vendor.plan)["limits"]
    themes = plan_themes(vendor)
    theme = LEGACY_THEME.get(vendor.storefront_template, "SALOUM")
    if theme not in themes:
        theme = themes[0]

    files = [b.image for b in Banner.objects.filter(vendor_id=vendor.pk).order_by("position", "created_at")]
    if not files and vendor.banner:
        files = [vendor.banner]
    images = []
    for file in files[: _cap(limits.get("banners"), MAX_SLIDES)]:
        size = _measure(file)
        if size:
            images.append(Image.objects.create(vendor_id=vendor.pk, image=file.name, width=size[0], height=size[1]))

    title = _shorten(vendor.storefront_headline, 80) or _shorten(vendor.name, 80)
    text = _shorten(vendor.storefront_subheadline, 200)
    button = {"button_label": "Découvrir la boutique", "button_link": {"kind": "page", "value": "/boutique"}}
    slides = [{"image": {"id": str(image.pk), "alt": ""}, "title": title if index == 0 else "",
               "text": text if index == 0 else "", **button}
              for index, image in enumerate(images)]
    sections = [_section("hero", {"slides": slides or [{"image": None, "title": title, "text": text, **button}]})]

    picked = _cap(limits.get("featured_products"), MAX_PRODUCTS)
    products = [str(pk) for pk in vendor.featured_products.order_by("created_at").values_list("pk", flat=True)]
    if picked and products:
        sections.append(_section("products", {"title": "Nos coups de cœur", "products": products[:picked]}))

    sections.append(_section("new_arrivals", {"title": "Nouveautés", "count": 8}))

    quotes = _cap(limits.get("testimonials"), MAX_TESTIMONIALS)
    testimonials = Testimonial.objects.filter(vendor_id=vendor.pk).order_by("position", "created_at")[:quotes]
    items = [{"author": _shorten(t.author_name, 80), "quote": _shorten(t.quote, 280),
              "rating": min(max(t.rating, 1), 5)} for t in testimonials if t.author_name and t.quote]
    if items:
        sections.append(_section("testimonials", {"title": "Ce qu’en disent nos clientes", "items": items}))

    return {
        "schema": SCHEMA,
        "theme": theme,
        "brand_color": DEFAULT_BRAND_COLOR,
        "fonts": 1,
        "site": default_site(),
        "sections": sections,
    }

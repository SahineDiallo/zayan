"""Outils communs aux tests du site des boutiques : images de test, médias
dans un dossier temporaire, document complet avec les onze types."""

import io
import shutil
import tempfile
import uuid

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image

from catalog.models import GammeDeProduit
from catalog.tests.factories import make_category, make_product
from storefront.models import StorefrontImage

MEDIA_ROOT = tempfile.mkdtemp(prefix="zayan-storefront-tests-")


def image_bytes(fmt="PNG", size=(40, 30), color=(200, 120, 90)):
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format=fmt)
    return buffer.getvalue()


def upload(name="photo.png", fmt="PNG", size=(40, 30)):
    content_type = {"PNG": "image/png", "JPEG": "image/jpeg", "WEBP": "image/webp", "GIF": "image/gif"}[fmt]
    return SimpleUploadedFile(name, image_bytes(fmt, size), content_type=content_type)


def make_image(vendor, size=(40, 30)):
    return StorefrontImage.objects.create(
        vendor=vendor, image=upload(size=size), width=size[0], height=size[1],
    )


def make_gamme(vendor, products=(), name=None):
    gamme = GammeDeProduit.objects.create(vendor=vendor, name=name or f"Coffret {uuid.uuid4().hex[:6]}", price=15000)
    gamme.products.set(products)
    return gamme


def link(kind="page", value="/boutique"):
    return {"kind": kind, "value": value}


def section(type_, settings, hidden=False):
    return {"id": str(uuid.uuid4()), "type": type_, "hidden": hidden, "settings": settings}


def full_document(vendor):
    """Un document valide qui contient les onze types de section."""
    category = make_category()
    product = make_product(vendor, category=category)
    other = make_product(vendor, category=make_category())
    gamme = make_gamme(vendor, [product, other])
    image = make_image(vendor)
    ref = {"id": str(image.id), "alt": "Pot de beurre de karité"}
    return {
        "schema": 1,
        "theme": "KARITE",
        "brand_color": "#2F5D50",
        "fonts": 1,
        "site": {
            "announcement": {"enabled": True, "text": "Livraison à Dakar en 24 h", "link": None},
            "menu": [{"label": "Boutique", "link": link()}],
            "footer": {"text": "Soins faits à Thiès.", "instagram": "https://www.instagram.com/awa",
                       "tiktok": "", "facebook": ""},
        },
        "sections": [
            section("hero", {"slides": [{"image": ref, "title": "  Des soins nés du karité  ", "text": "",
                                         "button_label": "Découvrir", "button_link": link()}]}),
            section("categories", {"title": "Nos catégories", "items": [
                {"category": str(category.id), "image": None, "label": ""},
                {"category": str(other.category_id), "image": ref, "label": "Corps"},
            ]}),
            section("gammes", {"title": "Nos coffrets", "gammes": [str(gamme.id)]}),
            section("products", {"title": "Coups de cœur", "products": [str(product.id), str(other.id)]}),
            section("category_products", {"title": "Visage", "category": str(category.id), "count": 4}),
            section("new_arrivals", {"title": "Nouveautés", "count": 8}),
            section("image_text", {"image": ref, "image_position": "left", "title": "Notre histoire",
                                   "text": "Née à Thiès.\nFaite à la main.", "button_label": "",
                                   "button_link": None}),
            section("promo", {"image": None, "title": "−20 % sur les huiles", "text": "",
                              "button_label": "J’en profite", "button_link": link("product", str(product.id))}),
            section("features", {"title": "", "items": [
                {"icon": "livraison", "title": "Livraison 24 h", "text": "À Dakar."},
                {"icon": "paiement", "title": "Paiement Wave", "text": ""},
            ]}),
            section("testimonials", {"title": "Elles en parlent", "items": [
                {"author": "Awa", "quote": "Ma peau dit merci.", "rating": 5},
            ]}),
            section("faq", {"title": "Questions fréquentes", "items": [
                {"question": "Livrez-vous à Thiès ?", "answer": "Oui, en 48 h."},
            ]}),
        ],
    }


@override_settings(MEDIA_ROOT=MEDIA_ROOT)
class StorefrontTestCase(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA_ROOT, ignore_errors=True)

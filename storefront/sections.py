"""Les onze types de section de l'accueil et les réglages du site, chacun
avec son sérialiseur DRF (champs, longueurs, objets de la boutique).

Le contexte des sérialiseurs porte `vendor` : tout objet cité (produit,
catégorie, gamme, image) doit appartenir à cette boutique. On vérifie
l'appartenance et non la visibilité : un produit archivé plus tard reste
dans le brouillon, et c'est la résolution (storefront/resolve.py) qui le
cache du site public."""

import uuid
from urllib.parse import urlsplit

from rest_framework import serializers

from catalog.models import Category, GammeDeProduit, Product

from .models import StorefrontImage

PAGE_PATHS = ("/", "/boutique", "/a-propos", "/contact")
LINK_KINDS = ("page", "product", "category", "gamme", "whatsapp", "url")
FEATURE_ICONS = (
    "livraison", "paiement", "echange", "conseil", "whatsapp", "naturel",
    "fait_main", "cadeau", "securite", "rapidite", "qualite", "coeur",
)
COUNTS = (4, 8, 12)
SOCIAL_DOMAINS = {
    "instagram": ("instagram.com",),
    "tiktok": ("tiktok.com",),
    "facebook": ("facebook.com", "fb.com"),
    "snapchat": ("snapchat.com",),
}

SECTION_TITLE = 60
LONG_TITLE = 80
BUTTON_LABEL = 30
ALT_TEXT = 150


def text(max_length, required=False):
    if required:
        return serializers.CharField(max_length=max_length)
    return serializers.CharField(max_length=max_length, allow_blank=True, required=False, default="")


def _as_uuid(value):
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        return None


def is_https_url(value):
    parts = urlsplit(value or "")
    return parts.scheme == "https" and bool(parts.hostname) and " " not in value


class VendorScoped:
    """Accès à la boutique du contexte."""

    @property
    def vendor(self):
        return self.context["vendor"]


def vendor_category_ids(vendor):
    """Catégories où la boutique a au moins un produit (quel que soit son état)."""
    return set(Product.objects.filter(vendor=vendor).values_list("category_id", flat=True))


class LinkSerializer(VendorScoped, serializers.Serializer):
    kind = serializers.ChoiceField(choices=LINK_KINDS)
    value = serializers.CharField(max_length=300, allow_blank=True, required=False, default="")

    def validate(self, data):
        kind, value = data["kind"], data["value"]
        error = None
        if kind == "page" and value not in PAGE_PATHS:
            error = "Choisissez une page du site."
        elif kind == "url" and not is_https_url(value):
            error = "L’adresse doit commencer par https://."
        elif kind == "product":
            pk = _as_uuid(value)
            if not pk or not Product.objects.filter(vendor=self.vendor, pk=pk).exists():
                error = "Ce produit n’est pas dans votre boutique."
        elif kind == "category":
            pk = _as_uuid(value)
            if not pk or pk not in vendor_category_ids(self.vendor):
                error = "Votre boutique n’a aucun produit dans cette catégorie."
        elif kind == "gamme":
            pk = _as_uuid(value)
            if not pk or not GammeDeProduit.objects.filter(vendor=self.vendor, pk=pk).exists():
                error = "Cette gamme n’est pas dans votre boutique."
        elif kind == "whatsapp":
            data["value"] = ""
        if error:
            raise serializers.ValidationError({"value": error})
        if kind in ("product", "category", "gamme"):
            data["value"] = str(_as_uuid(value))
        return data


class ImageRefSerializer(VendorScoped, serializers.Serializer):
    id = serializers.UUIDField()
    alt = text(ALT_TEXT)

    def validate_id(self, value):
        if not StorefrontImage.objects.filter(vendor=self.vendor, pk=value).exists():
            raise serializers.ValidationError("Cette image n’est pas dans votre médiathèque.")
        return value


class ButtonMixin:
    """Un bouton : libellé et lien, les deux ou aucun (ou obligatoire)."""

    button_required = False

    def validate(self, data):
        data = super().validate(data)
        label, target = data.get("button_label", ""), data.get("button_link")
        if self.button_required or label or target:
            errors = {}
            if not label:
                errors["button_label"] = "Donnez un texte au bouton."
            if not target:
                errors["button_link"] = "Choisissez où mène le bouton."
            if errors:
                raise serializers.ValidationError(errors)
        return data


def button_fields():
    return {
        "button_label": text(BUTTON_LABEL),
        "button_link": LinkSerializer(required=False, allow_null=True, default=None),
    }


class OwnedIdsField(serializers.ListField):
    """Liste d'identifiants d'objets de la boutique : ceux d'une autre
    boutique sont refusés, ceux qui n'existent plus sont retirés sans bruit."""

    model = None
    message = ""

    def __init__(self, **kwargs):
        super().__init__(child=serializers.UUIDField(), **kwargs)

    def to_internal_value(self, data):
        ids = super().to_internal_value(data)
        vendor = self.parent.context["vendor"]
        found = dict(self.model.objects.filter(pk__in=ids).values_list("pk", "vendor_id"))
        if any(owner != vendor.pk for owner in found.values()):
            raise serializers.ValidationError(self.message)
        unique = list(dict.fromkeys(ids))
        return [str(pk) for pk in unique if pk in found]


class ProductIdsField(OwnedIdsField):
    model = Product
    message = "Un des produits n’est pas dans votre boutique."


class GammeIdsField(OwnedIdsField):
    model = GammeDeProduit
    message = "Une des gammes n’est pas dans votre boutique."


class VendorCategoryField(serializers.UUIDField):
    def to_internal_value(self, data):
        pk = super().to_internal_value(data)
        vendor = self.parent.context["vendor"]
        if pk not in vendor_category_ids(vendor) or not Category.objects.filter(pk=pk).exists():
            raise serializers.ValidationError("Votre boutique n’a aucun produit dans cette catégorie.")
        return str(pk)


# --- Les sections -----------------------------------------------------------

class HeroSlideSerializer(ButtonMixin, VendorScoped, serializers.Serializer):
    image = ImageRefSerializer(required=False, allow_null=True, default=None)
    title = text(LONG_TITLE)
    text = text(200)
    button_label = button_fields()["button_label"]
    button_link = button_fields()["button_link"]


class HeroSerializer(serializers.Serializer):
    slides = HeroSlideSerializer(many=True, min_length=1, max_length=5)


class CategoryTileSerializer(VendorScoped, serializers.Serializer):
    category = VendorCategoryField()
    image = ImageRefSerializer(required=False, allow_null=True, default=None)
    label = text(40)


class CategoriesSerializer(serializers.Serializer):
    title = text(SECTION_TITLE)
    items = CategoryTileSerializer(many=True, min_length=2, max_length=8)


class GammesSerializer(serializers.Serializer):
    title = text(SECTION_TITLE)
    gammes = GammeIdsField(min_length=1, max_length=8)


class ProductsSerializer(serializers.Serializer):
    title = text(SECTION_TITLE)
    products = ProductIdsField(min_length=1, max_length=12)


class CategoryProductsSerializer(serializers.Serializer):
    title = text(SECTION_TITLE)
    category = VendorCategoryField()
    count = serializers.ChoiceField(choices=COUNTS)


class NewArrivalsSerializer(serializers.Serializer):
    title = text(SECTION_TITLE)
    count = serializers.ChoiceField(choices=COUNTS)


class ImageTextSerializer(ButtonMixin, VendorScoped, serializers.Serializer):
    image = ImageRefSerializer()
    image_position = serializers.ChoiceField(choices=("left", "right"), default="left")
    title = text(LONG_TITLE)
    text = text(600)
    button_label = button_fields()["button_label"]
    button_link = button_fields()["button_link"]


class PromoSerializer(ButtonMixin, VendorScoped, serializers.Serializer):
    button_required = True
    image = ImageRefSerializer(required=False, allow_null=True, default=None)
    title = text(LONG_TITLE, required=True)
    text = text(160)
    button_label = button_fields()["button_label"]
    button_link = button_fields()["button_link"]


class FeatureSerializer(serializers.Serializer):
    icon = serializers.ChoiceField(choices=FEATURE_ICONS)
    title = text(40, required=True)
    text = text(120)


class FeaturesSerializer(serializers.Serializer):
    title = text(SECTION_TITLE)
    items = FeatureSerializer(many=True, min_length=2, max_length=4)


class TestimonialSerializer(serializers.Serializer):
    author = text(80, required=True)
    quote = text(280, required=True)
    rating = serializers.IntegerField(min_value=1, max_value=5)


class TestimonialsSerializer(serializers.Serializer):
    title = text(SECTION_TITLE)
    items = TestimonialSerializer(many=True, min_length=1, max_length=8)


class FaqItemSerializer(serializers.Serializer):
    question = text(150, required=True)
    answer = text(800, required=True)


class FaqSerializer(serializers.Serializer):
    title = text(SECTION_TITLE)
    items = FaqItemSerializer(many=True, min_length=1, max_length=12)


SECTION_SERIALIZERS = {
    "hero": HeroSerializer,
    "categories": CategoriesSerializer,
    "gammes": GammesSerializer,
    "products": ProductsSerializer,
    "category_products": CategoryProductsSerializer,
    "new_arrivals": NewArrivalsSerializer,
    "image_text": ImageTextSerializer,
    "promo": PromoSerializer,
    "features": FeaturesSerializer,
    "testimonials": TestimonialsSerializer,
    "faq": FaqSerializer,
}


# --- Les réglages du site ---------------------------------------------------

class AnnouncementSerializer(serializers.Serializer):
    enabled = serializers.BooleanField(default=False)
    text = text(90)
    link = LinkSerializer(required=False, allow_null=True, default=None)

    def validate(self, data):
        if data["enabled"] and not data["text"]:
            raise serializers.ValidationError({"text": "Écrivez le message de la barre d’annonce."})
        return data


class MenuItemSerializer(serializers.Serializer):
    label = text(24, required=True)
    link = LinkSerializer()


class FooterSerializer(serializers.Serializer):
    text = text(280)
    instagram = serializers.CharField(max_length=300, allow_blank=True, required=False, default="")
    tiktok = serializers.CharField(max_length=300, allow_blank=True, required=False, default="")
    facebook = serializers.CharField(max_length=300, allow_blank=True, required=False, default="")
    snapchat = serializers.CharField(max_length=300, allow_blank=True, required=False, default="")

    def validate(self, data):
        errors = {}
        for network, domains in SOCIAL_DOMAINS.items():
            value = data.get(network, "")
            if not value:
                continue
            host = (urlsplit(value).hostname or "").lower()
            if not is_https_url(value) or not any(host == d or host.endswith("." + d) for d in domains):
                errors[network] = f"Collez l’adresse de votre page {network.capitalize()} (https://…)."
        if errors:
            raise serializers.ValidationError(errors)
        return data


class SiteSerializer(serializers.Serializer):
    announcement = AnnouncementSerializer()
    menu = MenuItemSerializer(many=True, max_length=6)
    footer = FooterSerializer()

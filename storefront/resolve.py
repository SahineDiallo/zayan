"""La page résolue : un document dont les identifiants sont remplacés par les
vrais objets (produits, catégories, gammes, images), avec le thème effectif
de l'offre. Partagée par l'aperçu de l'éditeur et le site public, pour que
l'aperçu montre exactement ce que verra le client (spec §7)."""

from catalog.models import Category, GammeDeProduit, Product
from catalog.serializers import CategorySerializer, GammePublicSerializer, ProductSerializer
from vendors.entitlements import effective_theme

from .models import StorefrontImage

IMAGE_FIELDS = {"image_text": ("image",), "promo": ("image",)}
LINK_FIELDS = ("button_link",)


def visible_products(vendor):
    return (
        Product.objects.filter(vendor=vendor, is_active=True, is_archived=False)
        .select_related("category", "fournisseur", "vendor", "unit")
        .prefetch_related("variants", "images")
    )


def _walk_links(document):
    """Tous les liens du document (boutons, barre d'annonce, menu)."""
    site = document.get("site", {})
    links = [site.get("announcement", {}).get("link")]
    links += [item.get("link") for item in site.get("menu", [])]
    for section in document["sections"]:
        settings = section["settings"]
        links.append(settings.get("button_link"))
        links += [slide.get("button_link") for slide in settings.get("slides", [])]
    return [link for link in links if link]


def _walk_images(sections):
    refs = []
    for section in sections:
        settings = section["settings"]
        refs += [slide.get("image") for slide in settings.get("slides", [])]
        if section["type"] == "categories":
            refs += [item.get("image") for item in settings["items"]]
        refs += [settings.get(field) for field in IMAGE_FIELDS.get(section["type"], ())]
    return [ref for ref in refs if ref]


class Resolver:
    def __init__(self, vendor, document, request):
        self.vendor, self.document, self.request = vendor, document, request
        self.sections = [s for s in document["sections"] if not s.get("hidden")]
        links = _walk_links({**document, "sections": self.sections})

        image_ids = {ref["id"] for ref in _walk_images(self.sections)}
        self.images = {str(i.pk): i for i in StorefrontImage.objects.filter(vendor=vendor, pk__in=image_ids)}

        product_ids = {pk for s in self.sections if s["type"] == "products" for pk in s["settings"]["products"]}
        product_ids |= {link["value"] for link in links if link["kind"] == "product"}
        products = visible_products(vendor).filter(pk__in=product_ids)
        data = ProductSerializer(products, many=True, context={"request": request}).data
        self.products = {item["pkId"]: item for item in data}

        category_ids = {item["category"] for s in self.sections if s["type"] == "categories"
                        for item in s["settings"]["items"]}
        category_ids |= {s["settings"]["category"] for s in self.sections if s["type"] == "category_products"}
        category_ids |= {link["value"] for link in links if link["kind"] == "category"}
        with_products = set(visible_products(vendor).values_list("category_id", flat=True))
        categories = Category.objects.filter(pk__in=category_ids & {str(pk) for pk in with_products}, is_active=True)
        self.categories = {str(c.pk): c for c in categories}

        gamme_ids = {pk for s in self.sections if s["type"] == "gammes" for pk in s["settings"]["gammes"]}
        gamme_ids |= {link["value"] for link in links if link["kind"] == "gamme"}
        gammes = GammeDeProduit.objects.filter(
            vendor=vendor, pk__in=gamme_ids, is_active=True, show_on_boutique=True,
        ).select_related("vendor").prefetch_related("products")
        self.gammes = {g["pkId"]: g for g in GammePublicSerializer(gammes, many=True, context={"request": request}).data}

    # --- objets --------------------------------------------------------------
    def url(self, file):
        return self.request.build_absolute_uri(file.url) if self.request else file.url

    def image(self, ref):
        if not ref:
            return None
        image = self.images.get(ref["id"])
        if image is None:
            return None
        return {"id": ref["id"], "url": self.url(image.image), "width": image.width, "height": image.height,
                "alt": ref.get("alt", "")}

    def category(self, pk):
        category = self.categories.get(pk)
        if category is None:
            return None
        data = CategorySerializer(category, context={"request": self.request}).data
        return {"id": pk, "name": category.name, "slug": category.slug, "image": data.get("image")}

    def link(self, link):
        """Lien résolu, ou None si sa cible n'est plus en ligne."""
        if not link:
            return None
        kind, value = link["kind"], link["value"]
        if kind == "product":
            target = self.products.get(value)
            return {**link, "slug": target["slug"]} if target else None
        if kind == "category":
            target = self.categories.get(value)
            return {**link, "slug": target.slug} if target else None
        if kind == "gamme":
            target = self.gammes.get(value)
            return {**link, "slug": target["slug"]} if target else None
        return dict(link)

    def button(self, settings):
        target = self.link(settings.get("button_link"))
        label = settings.get("button_label", "") if target else ""
        return {"button_label": label, "button_link": target}

    def latest(self, count, **filters):
        products = visible_products(self.vendor).filter(**filters).order_by("-created_at")[:count]
        return list(ProductSerializer(products, many=True, context={"request": self.request}).data)

    # --- sections ------------------------------------------------------------
    def section(self, section):
        """Réglages résolus, ou None si la section n'a plus rien à montrer."""
        kind, s = section["type"], section["settings"]
        if kind == "hero":
            slides = [{**slide, "image": self.image(slide.get("image")), **self.button(slide)}
                      for slide in s["slides"]]
            return {"slides": slides}
        if kind == "categories":
            items = []
            for item in s["items"]:
                category = self.category(item["category"])
                if category:
                    items.append({"category": category, "image": self.image(item.get("image")),
                                  "label": item.get("label") or category["name"]})
            return {"title": s["title"], "items": items} if items else None
        if kind == "gammes":
            gammes = [self.gammes[pk] for pk in s["gammes"] if pk in self.gammes]
            return {"title": s["title"], "gammes": gammes} if gammes else None
        if kind == "products":
            products = [self.products[pk] for pk in s["products"] if pk in self.products]
            return {"title": s["title"], "products": products} if products else None
        if kind == "category_products":
            category = self.category(s["category"])
            if not category:
                return None
            products = self.latest(s["count"], category_id=s["category"])
            return {"title": s["title"] or category["name"], "category": category, "count": s["count"],
                    "products": products} if products else None
        if kind == "new_arrivals":
            products = self.latest(s["count"])
            return {"title": s["title"], "count": s["count"], "products": products} if products else None
        if kind == "image_text":
            image = self.image(s["image"])
            return {**s, "image": image, **self.button(s)} if image else None
        if kind == "promo":
            button = self.button(s)
            return {**s, "image": self.image(s.get("image")), **button} if button["button_link"] else None
        return dict(s)

    def page(self):
        theme = effective_theme(self.vendor, self.document["theme"])
        site = self.document["site"]
        announcement = dict(site["announcement"])
        announcement["link"] = self.link(announcement.get("link"))
        menu = [{"label": item["label"], "link": link} for item in site["menu"]
                if (link := self.link(item["link"]))]
        sections = []
        for section in self.sections:
            settings = self.section(section)
            if settings is not None:
                sections.append({"id": section["id"], "type": section["type"], "settings": settings})
        return {
            "theme": theme,
            "brand_color": self.document["brand_color"],
            "fonts": self.document["fonts"] if theme == self.document["theme"] else 1,
            "site": {"announcement": announcement, "menu": menu, "footer": dict(site["footer"])},
            "sections": sections,
        }


def resolve_page(vendor, document, request):
    return Resolver(vendor, document, request).page()

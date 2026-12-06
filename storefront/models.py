"""Le site public d'une boutique : sa page d'accueil composée de sections
(brouillon et version publiée) et sa médiathèque. Le contenu du document est
décrit et vérifié dans storefront/document.py et storefront/sections.py."""

from django.conf import settings
from django.db import models
from PIL import Image

from catalog.models import TimeStampedModel


class StorefrontPage(TimeStampedModel):
    vendor = models.OneToOneField(
        "vendors.Vendor", on_delete=models.CASCADE, related_name="storefront_page",
    )
    # Document complet : thème, couleur, polices, réglages du site, sections.
    draft = models.JSONField()
    # Augmente à chaque enregistrement : deux onglets ne s'écrasent pas.
    draft_version = models.PositiveIntegerField(default=1)
    # Null tant que la boutique n'a rien publié.
    published = models.JSONField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
    )

    class Meta:
        verbose_name = "Accueil du site"
        verbose_name_plural = "Accueils des sites"

    def __str__(self):
        return f"Accueil de {self.vendor.name}"


class StorefrontImage(TimeStampedModel):
    vendor = models.ForeignKey(
        "vendors.Vendor", on_delete=models.CASCADE, related_name="storefront_images",
    )
    image = models.ImageField(upload_to="storefront/")
    # Mesurées après la compression du projet (catalog/services/image_processing.py :
    # WebP, 2 000 px au plus), que le compteur de dimensions de Django ne sait pas lire.
    width = models.PositiveIntegerField(default=0)
    height = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "Image du site"
        verbose_name_plural = "Images du site"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.vendor.name} — {self.image.name}"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        with self.image.open("rb") as file, Image.open(file) as picture:
            size = picture.size
        if size != (self.width, self.height):
            self.width, self.height = size
            type(self).objects.filter(pk=self.pk).update(width=self.width, height=self.height)

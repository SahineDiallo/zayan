from django.conf import settings
from django.db import models
from django.utils.text import slugify

from accounts.validators import senegal_phone_validator
from catalog.models import TimeStampedModel


class VendorStatus(models.TextChoices):
    PENDING = "PENDING", "En attente"
    APPROVED = "APPROVED", "Approuvée"
    REJECTED = "REJECTED", "Rejetée"
    SUSPENDED = "SUSPENDED", "Suspendue"


class StorefrontTemplate(models.TextChoices):
    MINIMAL = "MINIMAL", "Minimal"
    SPLIT = "SPLIT", "Duo"
    EDITORIAL = "EDITORIAL", "Éditorial"


class Vendor(TimeStampedModel):
    name = models.CharField(
        max_length=150,
        unique=True,
        error_messages={"unique": "Ce nom de boutique est déjà utilisé, veuillez en choisir un autre."},
    )
    slug = models.SlugField(unique=True, blank=True)
    logo = models.ImageField(upload_to="vendors/logos/", blank=True, null=True)
    banner = models.ImageField(upload_to="vendors/banners/", blank=True, null=True)
    description = models.TextField(blank=True)

    # Public storefront (/boutiques/{slug}) customization — fixed slots only,
    # no per-section reordering; see StorefrontTemplate for the 3 layouts.
    storefront_template = models.CharField(
        max_length=20, choices=StorefrontTemplate.choices, default=StorefrontTemplate.MINIMAL
    )
    storefront_headline = models.CharField(max_length=120, blank=True)
    storefront_subheadline = models.CharField(max_length=200, blank=True)
    featured_products = models.ManyToManyField(
        "catalog.Product", blank=True, related_name="featured_in_vendors"
    )

    phone = models.CharField(max_length=20, blank=True, validators=[senegal_phone_validator])
    email = models.EmailField(blank=True)
    wave_number = models.CharField(
        max_length=20,
        blank=True,
        validators=[senegal_phone_validator],
        help_text="Numéro Wave où les acheteurs envoient le paiement",
    )
    whatsapp_number = models.CharField(
        max_length=20,
        blank=True,
        validators=[senegal_phone_validator],
        help_text="Reçoit les notifications de nouvelle commande",
    )

    status = models.CharField(max_length=20, choices=VendorStatus.choices, default=VendorStatus.PENDING)
    approved_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_vendors",
    )
    rejection_reason = models.TextField(blank=True)

    # Monetization seam — not enforced anywhere yet, deliberately undecided.
    commission_rate = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)

    default_delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True, help_text="Interrupteur du vendeur lui-même (indépendant de l'approbation admin)")

    class Meta:
        verbose_name = "Vendeur"
        verbose_name_plural = "Vendeurs"
        ordering = ["name"]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class VendorBanner(TimeStampedModel):
    """Rotating hero images for a vendor's storefront — supplementary to the
    single Vendor.banner field, which stays untouched as a fallback for
    vendors who haven't uploaded any of these yet."""
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name="banners")
    image = models.ImageField(upload_to="vendors/storefront_banners/")
    position = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "Bannière de boutique"
        verbose_name_plural = "Bannières de boutique"
        ordering = ["position", "created_at"]

    def __str__(self):
        return f"{self.vendor.name} — bannière {self.position}"


class VendorStaffRole(models.TextChoices):
    OWNER = "OWNER", "Propriétaire"
    STAFF = "STAFF", "Employé"


class VendorStaff(TimeStampedModel):
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name="staff")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="vendor_memberships")
    role = models.CharField(max_length=10, choices=VendorStaffRole.choices, default=VendorStaffRole.OWNER)
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )

    # Ignored for OWNER rows (owner access always bypasses these — see
    # vendors/access.py) but still set True on owner creation for display
    # consistency. Default False so a freshly invited member starts with
    # nothing until the owner grants access — least-privilege for new hires.
    can_manage_products = models.BooleanField(default=False, verbose_name="Produits & Inventaire")
    can_manage_orders = models.BooleanField(default=False, verbose_name="Commandes")
    can_manage_settings = models.BooleanField(default=False, verbose_name="Paramètres")
    can_manage_storefront = models.BooleanField(default=False, verbose_name="Ma boutique")

    class Meta:
        verbose_name = "Membre du vendeur"
        verbose_name_plural = "Membres du vendeur"
        unique_together = ("vendor", "user")

    def __str__(self):
        return f"{self.user} @ {self.vendor} ({self.role})"


class VendorDeliveryZone(TimeStampedModel):
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name="delivery_zones")
    zone_name = models.CharField(max_length=100)
    fee = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        verbose_name = "Zone de livraison"
        verbose_name_plural = "Zones de livraison"
        unique_together = ("vendor", "zone_name")
        ordering = ["zone_name"]

    def __str__(self):
        return f"{self.vendor.name} - {self.zone_name} ({self.fee} FCFA)"

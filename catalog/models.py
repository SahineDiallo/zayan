import uuid
from django.db import models
from django.utils.text import slugify
from django.core.cache import cache
from django.conf import settings
from django.utils import timezone
from datetime import timedelta

class TimeStampedModel(models.Model):
    """
    An abstract base class model that provides self-updating
    'created' and 'modified' fields, plus UUID ID.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True

class Fournisseur(TimeStampedModel):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(blank=True, null=True)
    logo = models.ImageField(upload_to="suppliers/", blank=True, null=True)
    website = models.URLField(blank=True, null=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    country = models.CharField(max_length=100, blank=True, null=True)

    class Meta:
        ordering = ['name']
        verbose_name = "Fournisseur"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name

class Category(TimeStampedModel):
    name = models.CharField(max_length=100, unique=True, verbose_name="Nom de la catégorie")
    slug = models.SlugField(blank=True, null=True)
    description = models.TextField(blank=True)
    image = models.ImageField(upload_to="categories/", blank=True, null=True)
    is_active = models.BooleanField(default=True)
    parent = models.ForeignKey(
        'self', 
        on_delete=models.CASCADE, 
        null=True, 
        blank=True, 
        related_name='children',
        verbose_name="Catégorie parente"
    )
    tree_path = models.CharField(max_length=500, blank=True, db_index=True)
    level = models.IntegerField(default=0, db_index=True)

    class Meta:
        verbose_name = "Catégorie"
        verbose_name_plural = "Catégories"
        ordering = ['name']

    
    def get_all_descendant_ids(self):
        """Get IDs of all descendant categories including self"""
        ids = [self.id]
        
        # Get direct children
        children = self.children.filter(is_active=True)
        
        # Recursively get grandchildren
        for child in children:
            ids.extend(child.get_all_descendant_ids())
            
        return ids
    
    # Or if you want to get the actual objects:
    def get_all_descendants(self):
        """Get all descendant categories including self"""
        descendants = [self]
        
        children = self.children.filter(is_active=True)
        for child in children:
            descendants.extend(child.get_all_descendants())
            
        return descendants

    def save(self, *args, **kwargs):
        # Update tree_path and level
        if not self.slug:
            self.slug = slugify(self.name)

        if self.parent:
            self.tree_path = f"{self.parent.tree_path}/{self.pk}" if self.parent.tree_path else str(self.parent.pk)
            self.level = self.parent.level + 1
        else:
            self.tree_path = str(self.pk) if self.pk else ''
            self.level = 0
        super().save(*args, **kwargs)
    
    def get_all_descendant_ids(self, include_self=True):
        """
        Get all descendant category IDs efficiently.
        Default behavior includes the current category itself.
        
        Args:
            include_self (bool): Whether to include the current category's ID
        Returns:
            list: List of category IDs
        """
        # Cache key
        cache_key = f'category_descendants_{self.id}_{include_self}'
        
        # Try to get from cache first
        cached = cache.get(cache_key)
        if cached is not None:
            return cached
        
        # Use iterative BFS approach to get all descendants
        descendant_ids = []
        
        # Start with direct children
        queue = list(self.children.filter(is_active=True).values_list('id', flat=True))
        
        while queue:
            current_id = queue.pop(0)
            descendant_ids.append(current_id)
            
            # Get children of current category
            children_ids = Category.objects.filter(
                parent_id=current_id, 
                is_active=True
            ).values_list('id', flat=True)
            queue.extend(children_ids)
        
        # Add self if requested
        if include_self:
            descendant_ids.append(self.id)
        
        # Cache for 1 hour
        cache.set(cache_key, descendant_ids, 3600)
        
        return descendant_ids
    
    # Alternative: Simpler version without caching if you prefer
    def get_all_descendant_ids_simple(self):
        """
        Simple recursive version without caching.
        Includes current category ID.
        """
        ids = [self.id]
        
        # Get direct children
        children = self.children.filter(is_active=True)
        
        # Recursively get all descendants
        for child in children:
            ids.extend(child.get_all_descendant_ids_simple())
        
        return ids
    
    def get_descendant_categories(self):
        """
        Get all descendant category objects (not just IDs).
        """
        descendant_ids = self.get_all_descendant_ids(include_self=True)
        return Category.objects.filter(id__in=descendant_ids, is_active=True)


    def __str__(self):
        return self.name
    
class ProductType(models.TextChoices):
    SIMPLE = "SIMPLE", "Produit simple"
    VARIABLE = "VARIABLE", "Produit à variantes"

class Unit(TimeStampedModel):
    """Unit of measure a product is sold in (Pièce, ml, g, kg...)."""
    name = models.CharField(max_length=50, unique=True)
    abbreviation = models.CharField(max_length=10)

    class Meta:
        verbose_name = "Unité"
        verbose_name_plural = "Unités"
        ordering = ["name"]

    def __str__(self):
        return self.name

class ProductAttribute(TimeStampedModel):
    """A reusable, shared variant attribute (Couleur, Taille...) — like Odoo's product.attribute."""
    name = models.CharField(max_length=100, unique=True)

    class Meta:
        verbose_name = "Attribut de produit"
        verbose_name_plural = "Attributs de produit"
        ordering = ["name"]

    def __str__(self):
        return self.name

class ProductAttributeValue(TimeStampedModel):
    attribute = models.ForeignKey(ProductAttribute, on_delete=models.CASCADE, related_name="values")
    value = models.CharField(max_length=100)

    class Meta:
        verbose_name = "Valeur d'attribut"
        verbose_name_plural = "Valeurs d'attribut"
        unique_together = ("attribute", "value")
        ordering = ["attribute__name", "value"]

    def __str__(self):
        return f"{self.attribute.name}: {self.value}"

class Product(TimeStampedModel):
    name = models.CharField(max_length=200)
    slug = models.SlugField(unique=True, blank=True, null=True)
    # Facultative à la création : la fiche du produit rappelle de la remplir.
    description = models.TextField(blank=True)
    ingredients = models.TextField(blank=True, help_text="List of ingredients (INCI)")
    image = models.ImageField(upload_to="products/", default='/product-default.png', blank=True, null=True)
    sku = models.CharField(max_length=100, blank=True, help_text="Référence interne au vendeur (facultative)")
    product_type = models.CharField(
        max_length=10,
        choices=ProductType.choices,
        default=ProductType.SIMPLE
    )
    stock = models.PositiveIntegerField(
        default=0,
        help_text="Stock quantity for Simple Products (ignored if variants exist)"
    )
    # Foreign Keys now link to UUIDs
    fournisseur = models.ForeignKey(
        Fournisseur,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="products"
    )
    vendor = models.ForeignKey(
        'vendors.Vendor',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="products",
        help_text="Vendeur propriétaire (vide pour les produits historiques hors marketplace)",
    )
    unit = models.ForeignKey(
        Unit,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="products",
    )

    category = models.ForeignKey(
        Category,
        on_delete=models.CASCADE,
        related_name="products"
    )
    is_new = models.BooleanField(
        default=False, 
        help_text="Marquer comme nouveau produit (affiché dans la section Nouveautés)"
    )
    is_best_seller = models.BooleanField(
        default=False,
        help_text="Marquer comme meilleure vente (affiché dans la section Meilleures Ventes)"
    )
    is_gamme = models.BooleanField(
        default=False,
        help_text="Marquer comme produit vedette de la gamme (affiché dans la section Featured)"
    )
    
    # ✅ OPTIONAL: Track when product was added (useful for auto-marking new products)
    new_until = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Le produit sera considéré comme 'nouveau' jusqu'à cette date"
    )
    
    is_active = models.BooleanField(default=True)
    # Distinct from is_active (which also covers unpublished drafts): a
    # retired product the vendor no longer sells, hidden from the shop and
    # from the active inventory list, but kept for order history and can be
    # unarchived later. Never a substitute for deletion.
    is_archived = models.BooleanField(default=False, verbose_name="Archivé")

    class Meta:
        verbose_name = "Produit"
        verbose_name_plural = "Produits"
        ordering = ['-created_at']
        indexes = [
            # Matches ProductViewSet.mine()'s vendor_id + is_active/is_archived
            # filter combination, always sorted by the default -created_at.
            models.Index(fields=['vendor', 'is_active', 'is_archived', '-created_at']),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base_slug = slugify(self.name)
            slug = base_slug
            counter = 2
            while Product.objects.exclude(pk=self.pk).filter(slug=slug).exists():
                slug = f"{base_slug}-{counter}"
                counter += 1
            self.slug = slug
        if not self.pk and not self.new_until:  # New product being created
            self.new_until = timezone.now() + timedelta(days=30)
            self.is_new = True
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name

    @property
    def min_price(self):
        # Calculé sur self.variants.all() : aucune requête quand les variantes
        # sont préchargées (liste des produits), une seule sinon.
        active = [v for v in self.variants.all() if v.is_active]
        promos = [v.promo_price for v in active if v.promo_price is not None]
        prices = [v.price for v in active if v.price is not None]
        promo = min(promos) if promos else None
        normal = min(prices) if prices else None

        # A promo must never *raise* the displayed price — take whichever is
        # lower. (Stale promo_price values higher than the base price were
        # showing up as the product price.)
        if promo is not None and normal is not None:
            return min(promo, normal)
        return promo if promo is not None else normal
    
    @property
    def is_currently_new(self):
        """Returns True if product is marked as new AND within the new_until period"""
        if not self.is_new:
            return False
        if self.new_until and timezone.now() > self.new_until:
            return False
        return True

class Location(TimeStampedModel):
    """A vendor's own storage layout node (e.g. 'Étagère B'), optionally
    nested under another Location for sub-locations (e.g. 'Rangée 3' under
    'Étagère B'). Vendor-scoped, unlike Category which is marketplace-wide."""
    vendor = models.ForeignKey('vendors.Vendor', on_delete=models.CASCADE, related_name='locations')
    name = models.CharField(max_length=255)
    parent = models.ForeignKey(
        'self',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='children',
        verbose_name="Emplacement parent",
    )

    class Meta:
        verbose_name = "Emplacement"
        verbose_name_plural = "Emplacements"
        ordering = ['name']

    def __str__(self):
        return self.name

    def get_all_descendant_ids(self, include_self=True):
        ids = [self.id] if include_self else []
        for child in self.children.all():
            ids.extend(child.get_all_descendant_ids())
        return ids


# Une douchette réglée en QWERTY (réglage d'usine) sur un ordinateur AZERTY
# tape « & » pour « 1 », « é » pour « 2 »… Même table dans
# frontend/src/lib/barcode/scan.ts et la migration 0039.
_AZERTY_DIGITS = str.maketrans('&é"\'(-è_çà', "1234567890")
_AZERTY_ONLY = set('&é"\'(è_çà')  # « - » seul ne prouve rien (codes internes)


def normalize_barcode(value):
    """Code saisi -> code à comparer : espaces retirés, et un code tapé en
    AZERTY remis en chiffres. Un code qui contient autre chose (lettres)
    n'est pas touché."""
    code = (value or "").strip()
    if not _AZERTY_ONLY & set(code):
        return code
    if not all(c.isdigit() or c in '&é"\'(-è_çà' for c in code):
        return code
    return code.translate(_AZERTY_DIGITS)


def _ean13_check_digit(digits12):
    """Standard EAN-13 checksum: odd positions (1-indexed from the left) ×1,
    even positions ×3, sum mod 10, then 10-that (0 if already 0)."""
    total = sum(int(d) * (1 if i % 2 == 0 else 3) for i, d in enumerate(digits12))
    return (10 - (total % 10)) % 10


class ProductVariant(TimeStampedModel):
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="variants"
    )
    sku = models.CharField(max_length=100, unique=True, blank=True, null=True)
    # A real scannable EAN-13 — distinct from sku (the vendor's own internal
    # reference, free-text). Auto-generated on creation if the vendor doesn't
    # scan/type one, so every variant ends up with a barcode a phone/scanner
    # can read. Prefix 200-299 is reserved by the GS1 standard for in-store/
    # internal use (never allocated to a real manufacturer), which is exactly
    # this case — a marketplace generating its own codes, not reselling
    # branded goods with existing barcodes.
    barcode = models.CharField(max_length=13, unique=True, blank=True, null=True)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    promo_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    stock = models.PositiveIntegerField(default=0)
    size = models.CharField(max_length=250, blank=True, null=True)
    color = models.CharField(max_length=250, blank=True, null=True)
    attribute_values = models.ManyToManyField(
        ProductAttributeValue, blank=True, related_name="variants",
        help_text="Combinaison d'attributs (ex: Couleur=Rouge, Taille=M) — remplace size/color pour les produits créés via le tableau de bord vendeur",
    )
    image = models.ImageField(upload_to="products/", default='/media/product-default.png', blank=True, null=True)
    is_active = models.BooleanField(default=True)
    location = models.ForeignKey(
        Location, on_delete=models.SET_NULL, null=True, blank=True, related_name='variants',
        help_text="Emplacement dans la boutique",
    )

    class Meta:
        verbose_name = "Variante de produit"
        verbose_name_plural = "Variantes de produits"

    def __str__(self):
        return f"{self.product.name} - {self.sku}"

    @property
    def selling_price(self):
        """Prix réellement facturé : le prix promo s'il est inférieur au prix
        normal, sinon le prix normal. Seule source de vérité pour une commande
        en ligne — jamais le prix envoyé par le navigateur."""
        if self.promo_price is not None and self.promo_price < self.price:
            return self.promo_price
        return self.price

    def attribute_summary(self):
        """Human-readable combination label, e.g. 'Couleur: Rouge, Taille: M'."""
        return ", ".join(f"{v.attribute.name}: {v.value}" for v in self.attribute_values.select_related("attribute"))

    def generate_sku(self):
        # Using UUID first 8 chars for safer SKU generation if needed, or keep logic
        base = f"US-{str(self.product.id)[:8]}"
        if self.size: base += f"-{self.size}"
        if self.color: base += f"-{self.color[:3].upper()}"
        if not self.size and not self.color and self.pk:
            values = list(self.attribute_values.values_list("value", flat=True))
            for value in values:
                base += f"-{slugify(value)[:6].upper()}"
        return base

    def generate_barcode(self):
        """A fresh, unused EAN-13 under the 200-299 internal-use prefix —
        random (not derived from the id) so a retry after a collision just
        means trying again, same pattern as the SKU disambiguation loop
        below."""
        import random
        while True:
            digits12 = "20" + "".join(str(random.randint(0, 9)) for _ in range(10))
            candidate = digits12 + str(_ean13_check_digit(digits12))
            if not ProductVariant.objects.exclude(pk=self.pk).filter(barcode=candidate).exists():
                return candidate

    def save(self, *args, **kwargs):
        # self.pk is never None here even for a brand-new row: the `id` field
        # has `default=uuid.uuid4`, so Django populates the pk at instance
        # construction time, before the first save. `_state.adding` is the
        # actual insert-vs-update signal Django itself uses and stays True
        # until the first successful save regardless of PK type.
        creating = self._state.adding
        super().save(*args, **kwargs)
        update_fields = []
        if creating and not self.sku:
            # generate_sku()'s base ("US-{product id prefix}") has no
            # disambiguation of its own for a variant with no size/color/
            # attributes (e.g. a plain SIMPLE product) — a second such
            # variant on the same product would otherwise collide on the
            # unique constraint. Same retry idiom as generate_barcode().
            base = self.generate_sku()
            sku = base
            counter = 2
            while ProductVariant.objects.exclude(pk=self.pk).filter(sku=sku).exists():
                sku = f"{base}-{counter}"
                counter += 1
            self.sku = sku
            update_fields.append("sku")
        if creating and not self.barcode:
            self.barcode = self.generate_barcode()
            update_fields.append("barcode")
        if update_fields:
            super().save(update_fields=update_fields)


def _regenerate_variant_sku_from_attributes(sender, instance, action, **kwargs):
    """
    attribute_values is a M2M, so it can only be populated *after* the variant
    already exists — by the time ProductVariant.save() runs its auto-SKU logic
    on creation, attribute_values is still empty, so every attribute-only
    variant of a product would otherwise get the same bare "US-{id}" SKU and
    collide on the second one. Regenerate (with collision disambiguation) once
    values are actually attached, whichever code path attaches them.
    """
    if action != "post_add" or instance.size or instance.color:
        return
    base = instance.generate_sku()
    sku = base
    counter = 2
    while ProductVariant.objects.exclude(pk=instance.pk).filter(sku=sku).exists():
        sku = f"{base}-{counter}"
        counter += 1
    if instance.sku != sku:
        instance.sku = sku
        instance.save(update_fields=["sku"])


models.signals.m2m_changed.connect(
    _regenerate_variant_sku_from_attributes, sender=ProductVariant.attribute_values.through
)

class ProductImage(TimeStampedModel):
    """Additional gallery images for a product — Product.image stays the single cover/thumbnail."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to="products/gallery/")
    position = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "Image de produit"
        verbose_name_plural = "Images de produit"
        ordering = ["position", "created_at"]

    def __str__(self):
        return f"{self.product.name} — image {self.position}"

class ProductVideo(TimeStampedModel):
    """TikTok video links for a product — max 5 enforced at the API layer
    (ProductVideoViewSet.perform_create), not here, to give a clean error
    message rather than a raw IntegrityError."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="videos")
    tiktok_url = models.URLField()
    position = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "Vidéo de produit"
        verbose_name_plural = "Vidéos de produit"
        ordering = ["position", "created_at"]

    def __str__(self):
        return f"{self.product.name} — vidéo {self.position}"

class GammeDeProduit(TimeStampedModel):
    """A "Gamme" — a vendor's curated bundle of several of their own products,
    with its own normal + promo price and an independent storefront toggle."""
    name = models.CharField(max_length=255)
    slug = models.SlugField(unique=True, blank=True, null=True)
    description = models.TextField(blank=True)
    image = models.ImageField(upload_to="gammes/", blank=True, null=True)

    # The shop this gamme belongs to. Null only for legacy supplier kits.
    vendor = models.ForeignKey(
        "vendors.Vendor", on_delete=models.CASCADE, related_name="gammes",
        null=True, blank=True,
    )
    # The products in the bundle (a vendor picks from their own catalogue).
    products = models.ManyToManyField("catalog.Product", related_name="in_gammes", blank=True)
    # Legacy — kept so old rows/serializers don't break.
    variants = models.ManyToManyField(ProductVariant, related_name="gammes", blank=True)

    price = models.DecimalField(max_digits=10, decimal_places=2)              # normal
    promo_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)

    show_on_boutique = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)

    fournisseur = models.ForeignKey(
        Fournisseur, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="gammes", verbose_name="Curated by (Optional)",
    )

    class Meta:
        verbose_name = "Gamme de Produit (Bundle)"
        verbose_name_plural = "Gammes de Produit"
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name) or "gamme"
            slug, i = base, 2
            while GammeDeProduit.objects.exclude(pk=self.pk).filter(slug=slug).exists():
                slug = f"{base}-{i}"
                i += 1
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name

    # --- derived ---------------------------------------------------------

    @property
    def effective_price(self):
        if self.promo_price is not None and self.promo_price < self.price:
            return self.promo_price
        return self.price

    @property
    def components_total(self):
        """Sum of the component products' current prices — the 'valeur' before
        the bundle discount."""
        return sum((p.min_price or 0) for p in self.products.all())

    @property
    def available_stock(self):
        """How many bundles can be assembled — limited by the least-stocked
        component. 0 if any component is out of stock or there are none."""
        stocks = []
        for p in self.products.all():
            variant_stock = sum(v.stock for v in p.variants.all())
            stocks.append(variant_stock or (p.stock or 0))
        return min(stocks) if stocks else 0
    

# models.py - ADD THESE MODELS

from django.contrib.auth import get_user_model
from django.core.validators import MinValueValidator
from decimal import Decimal

User = get_user_model()

class OrderStatus(models.TextChoices):
    PENDING = "PENDING", "En attente"
    CONFIRMED = "CONFIRMED", "Confirmée"
    PROCESSING = "PROCESSING", "En cours de traitement"
    SHIPPED = "SHIPPED", "Expédiée"
    DELIVERED = "DELIVERED", "Livrée"
    CANCELLED = "CANCELLED", "Annulée"
    REFUNDED = "REFUNDED", "Remboursée"

class PaymentStatus(models.TextChoices):
    PENDING = "PENDING", "En attente"
    PAID = "PAID", "Payée"
    FAILED = "FAILED", "Échouée"
    REFUNDED = "REFUNDED", "Remboursée"

class PaymentMethod(models.TextChoices):
    CASH = "CASH", "Espèces à la livraison"
    CARD = "CARD", "Carte bancaire"
    MOBILE = "MOBILE", "Mobile Money"
    TRANSFER = "TRANSFER", "Virement bancaire"
    ORANGE_MONEY = "ORANGE_MONEY", "Orange Money"
    WAVE = "WAVE", "Wave"

class OrderChannel(models.TextChoices):
    ONLINE = "ONLINE", "En ligne"
    POS = "POS", "Vente en magasin"

class FulfilmentMode(models.TextChoices):
    # Zayan collects payment, picks up from each vendor and delivers. The
    # default and, for now, only path. VENDOR_DELIVERS is a seam for later.
    ZAYAN_DELIVERS = "ZAYAN_DELIVERS", "Livraison par Zayan"
    VENDOR_DELIVERS = "VENDOR_DELIVERS", "Livraison par le vendeur"

class Order(TimeStampedModel):
    """Main order model"""
    order_number = models.CharField(max_length=50, unique=True, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="orders", null=True, blank=True)
    # Distinguishes an in-person POS sale from a real online order — matters
    # because CASH already means "cash on delivery" for an online order, a
    # different thing from a POS sale paid on the spot (see OrderViewSet.pos_sale).
    channel = models.CharField(max_length=10, choices=OrderChannel.choices, default=OrderChannel.ONLINE)

    # Customer Information
    customer_name = models.CharField(max_length=200)
    customer_email = models.EmailField(blank=True, null=True)
    customer_phone = models.CharField(max_length=20)
    
    # Shipping Address
    shipping_address = models.TextField()
    shipping_city = models.CharField(max_length=100)
    shipping_region = models.CharField(max_length=100, blank=True)
    shipping_postal_code = models.CharField(max_length=20, blank=True)
    # Neighborhood ("quartier") picked from the shared Dakar list — plain
    # CharField (not a choices-enforced field) since both the checkout and
    # vendor delivery-zone forms already constrain the UI to the same shared
    # frontend list; keeping the backend loose avoids a migration every time
    # that list changes.
    shipping_quartier = models.CharField(max_length=100, blank=True)
    
    # Billing Address (optional, can be same as shipping)
    billing_address = models.TextField(blank=True)
    billing_city = models.CharField(max_length=100, blank=True)
    
    # Order Details
    status = models.CharField(
        max_length=20,
        choices=OrderStatus.choices,
        default=OrderStatus.PENDING
    )
    payment_status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING
    )
    payment_method = models.CharField(
        max_length=20,
        choices=PaymentMethod.choices,
        default=PaymentMethod.CASH
    )
    
    # Pricing
    subtotal = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    shipping_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    # True when no concrete fee could be resolved (unconfigured vendor, or
    # several vendors on the same order) — see catalog.services.shipping.
    # shipping_cost stays 0 in that case; the real number gets settled with
    # the courier directly (Delivery.cod_amount), not shown/charged here.
    shipping_cost_tbd = models.BooleanField(default=False)
    tax = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    
    # Additional Information
    notes = models.TextField(blank=True, help_text="Notes de la commande")
    tracking_number = models.CharField(max_length=100, blank=True)

    # Fulfilment & escrow
    fulfilment_mode = models.CharField(
        max_length=20, choices=FulfilmentMode.choices, default=FulfilmentMode.ZAYAN_DELIVERS
    )
    # Zayan's cut of an order = the delivery fee the buyer paid (stored in
    # shipping_cost) + this. 0 for now, kept as a seam.
    zayan_commission = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    # Wave checkout (buyer -> Zayan wallet)
    wave_checkout_session_id = models.CharField(max_length=32, blank=True)   # cos-...
    wave_transaction_id = models.CharField(max_length=32, blank=True)        # T...
    wave_launch_url = models.URLField(blank=True)
    wave_checkout_expires_at = models.DateTimeField(null=True, blank=True)
    payment_error_code = models.CharField(max_length=64, blank=True)

    # Cancellation / refund
    cancel_reason = models.CharField(max_length=255, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancelled_by_role = models.CharField(max_length=10, blank=True)  # BUYER / VENDOR / STAFF

    # Timestamps
    paid_at = models.DateTimeField(null=True, blank=True)
    shipped_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Commande"
        verbose_name_plural = "Commandes"
        ordering = ['-created_at']
        indexes = [
            # Matches OrderViewSet.mine()'s actual filter/sort shape: these
            # fields are always combined with the default -created_at order.
            models.Index(fields=['payment_status', '-created_at']),
            models.Index(fields=['channel', '-created_at']),
            models.Index(fields=['payment_method', '-created_at']),
            models.Index(fields=['status', '-created_at']),
        ]

    def save(self, *args, **kwargs):
        if not self.order_number:
            # ORD-YYYYMMDD-<random hex>. Randomized (not sequential) because
            # order_number doubles as a guest's bearer token for looking up
            # their own order without an account — a sequential counter would
            # let anyone enumerate a whole day's orders.
            from datetime import datetime
            import secrets
            date_str = datetime.now().strftime('%Y%m%d')
            for _ in range(5):
                candidate = f'ORD-{date_str}-{secrets.token_hex(4)}'
                if not Order.objects.filter(order_number=candidate).exists():
                    self.order_number = candidate
                    break
            else:
                self.order_number = f'ORD-{date_str}-{secrets.token_hex(6)}'

        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.order_number} - {self.customer_name}"

    def _cancel_emptied_deliveries(self):
        """Une livraison dont la boutique n'a plus d'article actif est annulée."""
        active_vendor_ids = set(
            self.items.exclude(status__in=[OrderStatus.CANCELLED, OrderStatus.REFUNDED])
            .values_list('product__vendor_id', flat=True)
        )
        self.deliveries.exclude(
            status__in=[DeliveryStatus.DELIVERED, DeliveryStatus.CANCELLED]
        ).exclude(vendor_id__in=active_vendor_ids).update(
            status=DeliveryStatus.CANCELLED, updated_at=timezone.now()
        )

    def sync_status_from_items(self):
        """Recompute the aggregate order status from its items' statuses.
        An order isn't Delivered/Shipped until ALL non-cancelled items reach
        that stage; it advances to Processing/Confirmed as soon as ANY item
        does; it's only Cancelled if EVERY item was cancelled."""
        statuses = list(self.items.values_list('status', flat=True))
        if not statuses:
            return
        self._cancel_emptied_deliveries()
        active = [s for s in statuses if s != OrderStatus.CANCELLED]
        if not active:
            new_status = OrderStatus.CANCELLED
        elif all(s == OrderStatus.DELIVERED for s in active):
            new_status = OrderStatus.DELIVERED
        elif any(s in (OrderStatus.SHIPPED, OrderStatus.DELIVERED) for s in active):
            new_status = OrderStatus.SHIPPED
        elif any(s == OrderStatus.PROCESSING for s in active):
            new_status = OrderStatus.PROCESSING
        elif any(s == OrderStatus.CONFIRMED for s in active):
            new_status = OrderStatus.CONFIRMED
        else:
            new_status = OrderStatus.PENDING

        if new_status == self.status:
            return
        update_fields = ['status', 'updated_at']
        self.status = new_status
        if new_status == OrderStatus.DELIVERED and not self.delivered_at:
            self.delivered_at = timezone.now()
            update_fields.append('delivered_at')
            # Cash-on-delivery: the courier collects payment at hand-off, so
            # "delivered" IS "paid" for this payment method — there is no
            # separate online payment step to wait on, unlike Wave/Orange
            # Money (paid independently, possibly before delivery even
            # starts). Online methods are never auto-flipped here.
            if self.payment_method == PaymentMethod.CASH and self.payment_status != PaymentStatus.PAID:
                self.payment_status = PaymentStatus.PAID
                self.paid_at = timezone.now()
                update_fields += ['payment_status', 'paid_at']
        if new_status == OrderStatus.SHIPPED and not self.shipped_at:
            self.shipped_at = timezone.now()
            update_fields.append('shipped_at')
        self.save(update_fields=update_fields)

    def calculate_totals(self):
        """Calculate order totals based on items"""
        self.subtotal = sum(item.line_total for item in self.items.all())

        # Delivery fee: each vendor's own config (or "à discuter" if none) —
        # never a flat platform-wide guess. See catalog.services.shipping.
        from catalog.services.shipping import compute_shipping
        vendor_ids = self.items.exclude(status=OrderStatus.CANCELLED).values_list(
            'product__vendor_id', flat=True
        )
        self.shipping_cost, self.shipping_cost_tbd = compute_shipping(
            vendor_ids, quartier=self.shipping_quartier
        )

        # Calculate total
        self.total = self.subtotal + self.shipping_cost + self.tax - self.discount
        self.save()

class OrderItem(TimeStampedModel):
    """Individual items in an order"""
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    # PROTECT, not CASCADE: an OrderItem is a financial/sales record. Deleting
    # the Product it points to must never silently wipe that history — Django
    # refuses the delete instead (see ProductViewSet.perform_destroy/bulk,
    # which turn that refusal into "deactivate it instead").
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="order_items")
    variant = models.ForeignKey(ProductVariant, on_delete=models.PROTECT, null=True, blank=True, related_name="order_items")
    
    # Store product details at time of purchase (in case product changes later)
    product_name = models.CharField(max_length=200)
    product_sku = models.CharField(max_length=100, blank=True)
    variant_details = models.CharField(max_length=200, blank=True)  # e.g., "Size: L, Color: Blue"
    
    # Pricing
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    # A flat FCFA amount off this LINE's total (not per-unit) — e.g. a POS
    # cashier knocking 500F off one damaged item. Independent of any
    # whole-order discount (Order.discount): both can apply to the same
    # sale, the line discount lands here, the order-level one reduces the
    # already-discounted subtotal further. Never negative, never more than
    # unit_price * quantity — enforced in save(), same clamp style as the
    # order-level discount in ProductViewSet.pos_sale.
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    line_total = models.DecimalField(max_digits=10, decimal_places=2, editable=False)

    # Per-item fulfillment status: an Order can mix items from several
    # vendors, so each vendor tracks only their own lines independently.
    # Order.status is derived from these (see Order.sync_status_from_items).
    status = models.CharField(max_length=20, choices=OrderStatus.choices, default=OrderStatus.PENDING)

    # True once this item's stock has actually left the shelf — see
    # catalog.services.inventory. Never touched at checkout: a WAVE item
    # deducts when Wave confirms payment, a CASH item deducts once its
    # vendor's delivery starts being prepared. Every deduct/restock path
    # checks this flag first, so none of them can double-fire.
    stock_deducted = models.BooleanField(default=False)

    class Meta:
        verbose_name = "Article de commande"
        verbose_name_plural = "Articles de commande"
        indexes = [
            # Matches OrderViewSet.mine()'s combined vendor-scope + status
            # filter (items__product__vendor_id__in=..., items__status=...).
            models.Index(fields=['product', 'status']),
        ]

    def save(self, *args, **kwargs):
        # Calculate line total, net of this line's own discount (never
        # negative, never more than the line's gross — same clamp the
        # order-level discount already applies in ProductViewSet.pos_sale).
        # Coerced to Decimal defensively: an older order-creation path still
        # passes unit_price as a plain float, which can't be mixed with a
        # Decimal discount_amount in arithmetic.
        gross = Decimal(str(self.unit_price)) * self.quantity
        discount = Decimal(str(self.discount_amount or 0))
        self.discount_amount = max(Decimal('0'), min(discount, gross))
        self.line_total = gross - self.discount_amount

        # Store product details
        if not self.product_name:
            self.product_name = self.product.name
        
        if self.variant:
            if not self.product_sku:
                # variant.sku is nullable; product_sku is not — never copy a
                # None into a NOT NULL column.
                self.product_sku = self.variant.sku or ''

            # Build variant details string
            details = []
            if self.variant.size:
                details.append(f"Taille: {self.variant.size}")
            if self.variant.color:
                details.append(f"Couleur: {self.variant.color}")
            if not details:
                summary = self.variant.attribute_summary()
                if summary:
                    details.append(summary)
            self.variant_details = ", ".join(details)
        elif self.product.sku and not self.product_sku:
            self.product_sku = self.product.sku

        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.product_name} x{self.quantity}"


class WaveWebhookEvent(models.Model):
    """One row per Wave webhook event id (EV_… / AE_…). Its existence is the
    idempotency guard — Wave may deliver the same event many times."""
    event_id = models.CharField(max_length=64, unique=True)
    event_type = models.CharField(max_length=64, blank=True)
    payload = models.JSONField(default=dict)
    received_at = models.DateTimeField(auto_now_add=True)
    processed_at = models.DateTimeField(null=True, blank=True)
    process_error = models.TextField(blank=True)

    class Meta:
        verbose_name = "Événement webhook Wave"
        verbose_name_plural = "Événements webhook Wave"
        ordering = ["-received_at"]

    def __str__(self):
        return f"{self.event_type} {self.event_id}"


class WhatsAppOutboundMessage(models.Model):
    """Journal de chaque WhatsApp envoyé (ou tenté) par Sendmako, avec la
    réponse exacte du fournisseur : permet de voir dans l'admin quel message
    est parti, lequel a échoué et pourquoi."""
    to = models.CharField(max_length=20, blank=True)
    to_raw = models.CharField(max_length=40, blank=True)
    kind = models.CharField(max_length=10, default="text")
    text = models.TextField(blank=True)
    ok = models.BooleanField(default=False)
    http_status = models.PositiveSmallIntegerField(null=True, blank=True)
    error = models.CharField(max_length=300, blank=True)
    response = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = "WhatsApp envoyé"
        verbose_name_plural = "WhatsApp envoyés"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{'✅' if self.ok else '❌'} {self.to or self.to_raw} · {self.created_at:%d/%m %H:%M}"


class WhatsAppInboundEvent(models.Model):
    """One row per Sendmako message_id — same idempotency guard as
    WaveWebhookEvent, since Sendmako can redeliver the same message.received
    webhook."""
    message_id = models.CharField(max_length=64, unique=True)
    # Sendmako envoie souvent l'expéditeur avec un suffixe WhatsApp
    # (« 221770000000@s.whatsapp.net », 27 caractères) : 20 faisait planter
    # la réception de ces messages sous PostgreSQL.
    from_number = models.CharField(max_length=64, blank=True)
    payload = models.JSONField(default=dict)
    received_at = models.DateTimeField(auto_now_add=True)
    processed_at = models.DateTimeField(null=True, blank=True)
    process_error = models.TextField(blank=True)

    class Meta:
        verbose_name = "Événement WhatsApp entrant"
        verbose_name_plural = "Événements WhatsApp entrants"
        ordering = ["-received_at"]

    def __str__(self):
        return f"{self.from_number} {self.message_id}"


class WhatsAppConversation(TimeStampedModel):
    """One row per (vendor, phone) pair — holds the assistant's in-progress
    slot-filling state between messages (e.g. "register_sale" waiting on a
    payment method) so a multi-turn exchange doesn't need to fit in a single
    WhatsApp message. `pending_action`/`slots` are cleared once the action is
    confirmed or the vendor abandons it; `history` is a short rolling
    transcript (role/content pairs) so Claude keeps conversational context
    without re-reading the whole thread from Sendmako each time."""
    vendor = models.ForeignKey("vendors.Vendor", on_delete=models.CASCADE, related_name="whatsapp_conversations")
    phone = models.CharField(max_length=20)
    pending_action = models.CharField(max_length=40, blank=True)
    slots = models.JSONField(default=dict, blank=True)
    history = models.JSONField(default=list, blank=True)
    last_message_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Conversation WhatsApp"
        verbose_name_plural = "Conversations WhatsApp"
        unique_together = ("vendor", "phone")

    def __str__(self):
        return f"{self.vendor.name} · {self.phone}"

    def reset_pending(self):
        self.pending_action = ""
        self.slots = {}
        self.save(update_fields=["pending_action", "slots", "updated_at"])


class SettlementStatus(models.TextChoices):
    PENDING = "PENDING", "À régler"
    PROCESSING = "PROCESSING", "En cours"
    PAID = "PAID", "Payé"
    FAILED = "FAILED", "Échoué"
    REVERSED = "REVERSED", "Annulé"


class VendorSettlement(TimeStampedModel):
    """One vendor's share of one paid order, paid out via a Wave payout to the
    vendor's Wave number. `idempotency_key` is generated once here and reused
    on every payout attempt — a different key with the same body would send
    the money twice."""

    order = models.ForeignKey("catalog.Order", on_delete=models.CASCADE, related_name="settlements")
    vendor = models.ForeignKey("vendors.Vendor", on_delete=models.PROTECT, related_name="settlements")

    gross_amount = models.DecimalField(max_digits=10, decimal_places=2)   # vendor's line totals
    fee_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)  # commission (0 for now)
    net_amount = models.DecimalField(max_digits=10, decimal_places=2)     # what we pay the vendor

    status = models.CharField(max_length=12, choices=SettlementStatus.choices, default=SettlementStatus.PENDING)
    idempotency_key = models.UUIDField(default=uuid.uuid4, editable=False)
    wave_payout_id = models.CharField(max_length=32, blank=True)          # pt-...
    wave_fee = models.CharField(max_length=16, blank=True)
    error_code = models.CharField(max_length=64, blank=True)
    error_message = models.TextField(blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Règlement vendeur"
        verbose_name_plural = "Règlements vendeur"
        unique_together = ("order", "vendor")
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.vendor.name} · {self.order.order_number} · {self.net_amount} ({self.status})"


class CommissionSource(models.TextChoices):
    ESCROW = "ESCROW", "Prélevée au règlement"   # withheld from the Wave payout
    POS = "POS", "Vente en caisse"               # vendor holds the cash → owed


class CommissionStatus(models.TextChoices):
    COLLECTED = "COLLECTED", "Encaissée"
    OWED = "OWED", "À régler"
    WAIVED = "WAIVED", "Annulée"


class CommissionEntry(TimeStampedModel):
    """One commission line for one (order, vendor). For online / cash-on-
    delivery orders Zayan holds the money, so the % is withheld from the
    vendor's payout (source=ESCROW, status=COLLECTED). For in-shop POS sales
    the vendor keeps the cash, so the % is recorded as OWED and billed later."""

    vendor = models.ForeignKey("vendors.Vendor", on_delete=models.CASCADE, related_name="commission_entries")
    order = models.ForeignKey("catalog.Order", on_delete=models.CASCADE, related_name="commission_entries")
    settlement = models.ForeignKey(
        "catalog.VendorSettlement", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="commission_entries",
    )
    basis_amount = models.DecimalField(max_digits=12, decimal_places=2)   # vendor's product subtotal
    rate = models.DecimalField(max_digits=5, decimal_places=2)            # e.g. 6.00
    amount = models.DecimalField(max_digits=12, decimal_places=2)         # basis * rate / 100
    source = models.CharField(max_length=10, choices=CommissionSource.choices)
    status = models.CharField(max_length=10, choices=CommissionStatus.choices, default=CommissionStatus.OWED)
    collected_at = models.DateTimeField(null=True, blank=True)
    collected_ref = models.CharField(max_length=64, blank=True)   # Wave txn / checkout id
    idempotency_key = models.UUIDField(default=uuid.uuid4, editable=False)

    class Meta:
        verbose_name = "Commission"
        verbose_name_plural = "Commissions"
        unique_together = ("order", "vendor")
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.vendor_id} · {self.order.order_number} · {self.amount} ({self.status})"


class CommissionPaymentStatus(models.TextChoices):
    PENDING = "PENDING", "En attente"
    COMPLETED = "COMPLETED", "Payé"
    FAILED = "FAILED", "Échoué"


class CommissionPayment(TimeStampedModel):
    """A vendor settling their outstanding POS commission via a Wave checkout.
    `entry_ids` snapshots which CommissionEntry rows this payment covers."""

    vendor = models.ForeignKey("vendors.Vendor", on_delete=models.CASCADE, related_name="commission_payments")
    amount = models.PositiveIntegerField(help_text="FCFA, whole")
    entry_ids = models.JSONField(default=list)
    status = models.CharField(
        max_length=12, choices=CommissionPaymentStatus.choices, default=CommissionPaymentStatus.PENDING
    )
    wave_checkout_session_id = models.CharField(max_length=32, blank=True)
    wave_launch_url = models.URLField(blank=True)
    wave_transaction_id = models.CharField(max_length=32, blank=True)
    wave_checkout_expires_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    payout_status = models.CharField(
        max_length=12, choices=CommissionPaymentStatus.choices, default=CommissionPaymentStatus.PENDING
    )
    payout_idempotency_key = models.UUIDField(default=uuid.uuid4, editable=False)
    payout_wave_id = models.CharField(max_length=32, blank=True)
    payout_error = models.TextField(blank=True)

    class Meta:
        verbose_name = "Paiement de commission"
        verbose_name_plural = "Paiements de commission"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.vendor_id} · {self.amount} ({self.status})"


class Cart(TimeStampedModel):
    """Shopping cart for anonymous and authenticated users"""
    user = models.OneToOneField(User, on_delete=models.CASCADE, null=True, blank=True, related_name="cart")
    session_key = models.CharField(max_length=40, blank=True, null=True)  # For anonymous users

    class Meta:
        verbose_name = "Panier"
        verbose_name_plural = "Paniers"

    def __str__(self):
        return f"Cart for {self.user.email if self.user else self.session_key}"
    
    @property
    def total_items(self):
        return sum(item.quantity for item in self.items.all())
    
    @property
    def subtotal(self):
        return sum(item.line_total for item in self.items.all())
    
    @property
    def shipping_cost(self):
        # Frais de la boutique, comme à la commande (0 s'ils sont « à
        # discuter ») : ni forfait, ni livraison gratuite imposée par Zayan.
        from catalog.services.shipping import compute_shipping
        fee, _ = compute_shipping(self.items.values_list('product__vendor_id', flat=True))
        return fee
    
    @property
    def total(self):
        return self.subtotal + self.shipping_cost

class CartItem(TimeStampedModel):
    """Items in a shopping cart"""
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="cart_items")
    variant = models.ForeignKey(ProductVariant, on_delete=models.CASCADE, null=True, blank=True, related_name="cart_items")
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)], default=1)

    class Meta:
        verbose_name = "Article du panier"
        verbose_name_plural = "Articles du panier"
        unique_together = ['cart', 'product', 'variant']  # Prevent duplicates

    def __str__(self):
        return f"{self.product.name} x{self.quantity}"
    
    @property
    def unit_price(self):
        """Get current price of the variant or product"""
        if self.variant:
            promo = self.variant.promo_price
            base = self.variant.price
            # Promo only applies when it's actually cheaper.
            return min(promo, base) if promo is not None else base
        return self.product.min_price
    
    @property
    def line_total(self):
        return Decimal(str(self.unit_price)) * self.quantity
    
    @property
    def variant_display(self):
        """Display variant details"""
        if not self.variant:
            return ""
        
        details = []
        if self.variant.size:
            details.append(f"Taille: {self.variant.size}")
        if self.variant.color:
            details.append(f"Couleur: {self.variant.color}")
        if not details:
            summary = self.variant.attribute_summary()
            if summary:
                details.append(summary)
        return ", ".join(details)


# ===========================================================================
# Delivery operations — each vendor runs their own livreurs; a multi-vendor
# order is split into one Delivery per vendor. Zayan staff see everything.
# ===========================================================================

class VehicleType(models.TextChoices):
    MOTO = "MOTO", "Moto (2 roues)"
    TRICYCLE = "TRICYCLE", "Tricycle (3 roues)"
    CAR = "CAR", "Voiture"
    VAN = "VAN", "Camionnette"
    BICYCLE = "BICYCLE", "Vélo"
    ON_FOOT = "ON_FOOT", "À pied"


class DriverPayMode(models.TextChoices):
    NONE = "NONE", "Non suivi"
    DAILY = "DAILY", "Par jour"
    MONTHLY = "MONTHLY", "Par mois"
    PER_DELIVERY = "PER_DELIVERY", "Par livraison"


class Driver(TimeStampedModel):
    """A livreur owned by one vendor. The vendor adds and manages their own;
    Zayan staff can view every vendor's roster."""
    vendor = models.ForeignKey(
        "vendors.Vendor", on_delete=models.CASCADE, related_name="drivers"
    )
    name = models.CharField(max_length=150, help_text="Nom d'affichage")
    full_name = models.CharField(max_length=200, blank=True, help_text="Nom complet")
    phone = models.CharField(max_length=20)
    vehicle_type = models.CharField(
        max_length=12, choices=VehicleType.choices, default=VehicleType.MOTO
    )
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    # Compte de l'espace livreur (/livreur). Une même personne peut livrer pour
    # plusieurs boutiques : un compte, plusieurs fiches.
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="driver_profiles",
    )
    # Paie suivie par la boutique (voir catalog.services.driver_accounts).
    pay_mode = models.CharField(max_length=12, choices=DriverPayMode.choices, default=DriverPayMode.NONE)
    pay_rate = models.DecimalField(
        max_digits=10, decimal_places=2, default=0,
        help_text="Montant par jour, par mois ou par livraison selon le mode de paie",
    )

    class Meta:
        verbose_name = "Livreur"
        verbose_name_plural = "Livreurs"
        ordering = ["-is_active", "name"]

    def __str__(self):
        return f"{self.name} ({self.phone})"


class DeliveryStatus(models.TextChoices):
    UNASSIGNED = "UNASSIGNED", "À assigner"
    ASSIGNED = "ASSIGNED", "Assignée"
    PREPARING = "PREPARING", "En préparation"
    PICKED_UP = "PICKED_UP", "Colis récupéré"
    OUT_FOR_DELIVERY = "OUT_FOR_DELIVERY", "En livraison"
    DELIVERED = "DELIVERED", "Livrée"
    FAILED = "FAILED", "Échec"
    # Tous les articles de la boutique ont été annulés : jamais une étape
    # choisie à la main (voir Order.sync_status_from_items).
    CANCELLED = "CANCELLED", "Annulée"


class Delivery(TimeStampedModel):
    """One vendor's slice of one order, physically delivered by that vendor's
    livreur. Marking it DELIVERED advances that vendor's items to DELIVERED and
    releases that vendor's payout — independently of the other vendors on the
    same order."""

    order = models.ForeignKey("catalog.Order", on_delete=models.CASCADE, related_name="deliveries")
    vendor = models.ForeignKey(
        "vendors.Vendor", on_delete=models.CASCADE, related_name="deliveries"
    )
    driver = models.ForeignKey(
        Driver, on_delete=models.SET_NULL, null=True, blank=True, related_name="deliveries"
    )
    status = models.CharField(
        max_length=20, choices=DeliveryStatus.choices, default=DeliveryStatus.UNASSIGNED
    )
    # Copied from the order at creation so deliveries can be grouped/filtered by
    # quartier without a join, and survive a later order edit.
    quartier = models.CharField(max_length=100, blank=True)

    assigned_at = models.DateTimeField(null=True, blank=True)
    preparing_at = models.DateTimeField(null=True, blank=True)
    picked_up_at = models.DateTimeField(null=True, blank=True)
    out_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    failed_at = models.DateTimeField(null=True, blank=True)

    # Proof of delivery
    recipient_name = models.CharField(max_length=150, blank=True)
    proof_photo = models.ImageField(upload_to="delivery_proofs/", null=True, blank=True)
    delivery_note = models.TextField(blank=True)
    failure_reason = models.TextField(blank=True)

    # Cash the courier collects on hand-off (delivery fee — paid in cash, never
    # online). Informational; reconciled by the vendor / staff.
    cod_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    cod_collected = models.BooleanField(default=False)
    # La boutique a reçu du livreur l'argent encaissé à la porte.
    cod_remitted_at = models.DateTimeField(null=True, blank=True)
    cod_remitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+",
    )

    class Meta:
        verbose_name = "Livraison"
        verbose_name_plural = "Livraisons"
        ordering = ["-created_at"]
        unique_together = ("order", "vendor")

    def __str__(self):
        return f"Livraison {self.order.order_number} · {self.vendor_id} ({self.status})"


class VendorQuartierDefault(TimeStampedModel):
    """Default livreur for a quartier, per vendor. A new order in that quartier
    is auto-assigned to this livreur (the vendor can still reassign)."""
    vendor = models.ForeignKey(
        "vendors.Vendor", on_delete=models.CASCADE, related_name="quartier_defaults"
    )
    quartier = models.CharField(max_length=100)
    driver = models.ForeignKey(Driver, on_delete=models.CASCADE, related_name="quartier_defaults")

    class Meta:
        verbose_name = "Livreur par défaut (quartier)"
        verbose_name_plural = "Livreurs par défaut (quartier)"
        unique_together = ("vendor", "quartier")
        ordering = ["quartier"]

    def __str__(self):
        return f"{self.vendor_id} · {self.quartier} → {self.driver.name}"


# ===========================================================================
# Refunds & disputes — buyer protection around the escrow.
# ===========================================================================

class RefundStatus(models.TextChoices):
    PENDING = "PENDING", "En cours"
    DONE = "DONE", "Effectué"
    FAILED = "FAILED", "Échoué"


class RefundChannel(models.TextChoices):
    CHECKOUT_REFUND = "CHECKOUT_REFUND", "Remboursement Wave (checkout)"
    PAYOUT_REVERSAL = "PAYOUT_REVERSAL", "Reprise du versement vendeur"
    MANUAL = "MANUAL", "Manuel / hors ligne"


class Refund(TimeStampedModel):
    order = models.ForeignKey("catalog.Order", on_delete=models.CASCADE, related_name="refunds")
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    reason = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=10, choices=RefundStatus.choices, default=RefundStatus.PENDING)
    channel = models.CharField(
        max_length=20, choices=RefundChannel.choices, default=RefundChannel.CHECKOUT_REFUND
    )
    idempotency_key = models.UUIDField(default=uuid.uuid4, editable=False)
    wave_refund_id = models.CharField(max_length=64, blank=True)
    error = models.TextField(blank=True)
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )

    class Meta:
        verbose_name = "Remboursement"
        verbose_name_plural = "Remboursements"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Remboursement {self.amount} · {self.order.order_number} ({self.status})"


class ClaimReason(models.TextChoices):
    NOT_RECEIVED = "NOT_RECEIVED", "Commande non reçue"
    DAMAGED = "DAMAGED", "Produit endommagé"
    WRONG_ITEM = "WRONG_ITEM", "Mauvais produit"
    NOT_AS_DESCRIBED = "NOT_AS_DESCRIBED", "Non conforme à la description"
    CHANGED_MIND = "CHANGED_MIND", "Changement d'avis"
    VENDOR_REJECTED = "VENDOR_REJECTED", "Refusée par le vendeur"
    OTHER = "OTHER", "Autre"


class ClaimStatus(models.TextChoices):
    OPEN = "OPEN", "Ouvert"
    RESOLVED_REFUND = "RESOLVED_REFUND", "Résolu — remboursé"
    RESOLVED_REPLACED = "RESOLVED_REPLACED", "Résolu — renvoyé"
    RESOLVED_REJECTED = "RESOLVED_REJECTED", "Rejeté"
    CANCELLED = "CANCELLED", "Annulé"


class ClaimRole(models.TextChoices):
    BUYER = "BUYER", "Acheteur"
    VENDOR = "VENDOR", "Vendeur"
    STAFF = "STAFF", "Équipe Zayan"


class Claim(TimeStampedModel):
    """A dispute on an order — opened by the buyer (bearer token), a vendor, or
    staff. Resolved by staff in /gestion, which may trigger a refund and/or a
    manual reversal of an already-paid vendor settlement."""

    order = models.ForeignKey("catalog.Order", on_delete=models.CASCADE, related_name="claims")
    opened_by_role = models.CharField(max_length=10, choices=ClaimRole.choices)
    opened_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    contact_phone = models.CharField(max_length=20, blank=True)
    reason = models.CharField(max_length=20, choices=ClaimReason.choices)
    detail = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=ClaimStatus.choices, default=ClaimStatus.OPEN)
    resolution_note = models.TextField(blank=True)
    resolved_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Litige"
        verbose_name_plural = "Litiges"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Litige {self.order.order_number} · {self.reason} ({self.status})"


class ExpenseCategory(models.TextChoices):
    RENT = "RENT", "Loyer"
    ELECTRICITY = "ELECTRICITY", "Électricité"
    WATER = "WATER", "Eau"
    SUPPLIES = "SUPPLIES", "Fournitures"
    SALARY = "SALARY", "Salaire"
    TRANSPORT = "TRANSPORT", "Transport"
    DRIVERS = "DRIVERS", "Livreurs"
    OTHER = "OTHER", "Autre"


# A cost's "nature" for the Dépenses page's Charges Fixes / Variables split —
# a fixed mapping from category, not a vendor-editable field: rent/utilities/
# salaries recur at a predictable amount regardless of sales volume, while
# supplies/transport/other scale with activity. OTHER defaults to variable
# (the more conservative assumption for an unclassified cost).
FIXED_EXPENSE_CATEGORIES = {
    ExpenseCategory.RENT, ExpenseCategory.ELECTRICITY, ExpenseCategory.WATER, ExpenseCategory.SALARY,
}


class ExpenseRecurrence(models.TextChoices):
    NONE = "NONE", "Ponctuelle"
    DAILY = "DAILY", "Quotidienne"
    WEEKLY = "WEEKLY", "Hebdomadaire"
    MONTHLY = "MONTHLY", "Mensuelle"


class ExpensePaymentMethod(models.TextChoices):
    """How the vendor themself paid a cost — distinct from catalog.PaymentMethod,
    which is how a *customer* paid for an order. Kept separate rather than
    reusing that enum: an expense is never paid by card-on-delivery or mobile
    money in the customer-checkout sense, and conflating the two would let
    irrelevant options leak into this picker."""
    WAVE = "WAVE", "Wave"
    ORANGE_MONEY = "ORANGE_MONEY", "Orange Money"
    CASH = "CASH", "Espèces"
    TRANSFER = "TRANSFER", "Virement"


class Expense(TimeStampedModel):
    """A cost the vendor logs against their own shop — rent, utilities,
    salaries, etc. One flat ledger rather than a separate payroll system:
    a salary is just an Expense with category=SALARY and staff_member set,
    so it gets the same recurring/monthly treatment as rent for free.

    Recurring rows (recurrence != NONE) are templates, not the actual spend:
    generate_recurring_expenses (management command, run from cron) creates
    the real dated Expense row for each period and advances next_due_date —
    same dedup-by-persistent-field pattern as check_low_stock/
    send_weekly_digest, since a cron-invoked command is a fresh process each
    run and can't rely on in-memory state to avoid double-firing."""
    vendor = models.ForeignKey("vendors.Vendor", on_delete=models.CASCADE, related_name="expenses")
    category = models.CharField(max_length=20, choices=ExpenseCategory.choices)
    label = models.CharField(max_length=150, help_text="Ex: Loyer boutique, Salaire Fatou")
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    date = models.DateField(help_text="Date de la dépense")
    notes = models.TextField(blank=True)
    payment_method = models.CharField(
        max_length=20, choices=ExpensePaymentMethod.choices, blank=True,
        help_text="Comment cette dépense a été réglée (facultatif)",
    )

    # Optional link for category=SALARY rows — lets the expense list show
    # who a salary payment was for without duplicating a payroll system.
    staff_member = models.ForeignKey(
        "vendors.VendorStaff", on_delete=models.SET_NULL, null=True, blank=True, related_name="salary_expenses"
    )
    # Paie d'un livreur (category=DRIVERS), créée depuis son relevé.
    driver = models.ForeignKey(
        Driver, on_delete=models.SET_NULL, null=True, blank=True, related_name="pay_expenses"
    )

    # Recurrence: NONE means this row IS the one-off spend. Any other value
    # means this row is the recurring template, and each period's actual
    # spend is a separate Expense row (recurrence=NONE) created by the cron
    # command below, linked back via generated_from.
    recurrence = models.CharField(max_length=10, choices=ExpenseRecurrence.choices, default=ExpenseRecurrence.NONE)
    next_due_date = models.DateField(null=True, blank=True, help_text="Prochaine génération automatique (récurrentes uniquement)")
    is_active = models.BooleanField(default=True, help_text="Une récurrence désactivée n'est plus générée automatiquement")
    generated_from = models.ForeignKey(
        "self", on_delete=models.SET_NULL, null=True, blank=True, related_name="generated_entries"
    )

    class Meta:
        verbose_name = "Dépense"
        verbose_name_plural = "Dépenses"
        ordering = ["-date", "-created_at"]

    def __str__(self):
        return f"{self.vendor.name} · {self.label} · {self.amount:,.0f} FCFA"


class MarketingImage(TimeStampedModel):
    """An image uploaded specifically to attach to a WhatsApp marketing
    message (a promo banner, a flyer...) — kept separate from ProductImage
    since it isn't part of the product's permanent gallery, just a one-off
    asset for a campaign send."""
    vendor = models.ForeignKey("vendors.Vendor", on_delete=models.CASCADE, related_name="marketing_images")
    image = models.ImageField(upload_to="marketing/")

    class Meta:
        verbose_name = "Image marketing"
        verbose_name_plural = "Images marketing"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.vendor.name} — image marketing {self.id}"
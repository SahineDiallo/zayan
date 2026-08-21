import uuid
from django.db import models
from django.utils.text import slugify
from django.db.models import Min
from django.core.cache import cache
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
    description = models.TextField()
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

    class Meta:
        verbose_name = "Produit"
        verbose_name_plural = "Produits"
        ordering = ['-created_at']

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
        promo = self.variants.filter(
            is_active=True,
            promo_price__isnull=False
        ).aggregate(Min("promo_price"))["promo_price__min"]

        normal = self.variants.filter(
            is_active=True
        ).aggregate(Min("price"))["price__min"]

        return promo if promo else normal
    
    @property
    def is_currently_new(self):
        """Returns True if product is marked as new AND within the new_until period"""
        if not self.is_new:
            return False
        if self.new_until and timezone.now() > self.new_until:
            return False
        return True

class ProductVariant(TimeStampedModel):
    product = models.ForeignKey(
        Product, 
        on_delete=models.CASCADE, 
        related_name="variants"
    )
    sku = models.CharField(max_length=100, unique=True, blank=True, null=True)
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

    class Meta:
        verbose_name = "Variante de produit"
        verbose_name_plural = "Variantes de produits"

    def __str__(self):
        return f"{self.product.name} - {self.sku}"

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

    def save(self, *args, **kwargs):
        creating = self.pk is None
        super().save(*args, **kwargs)
        if creating and not self.sku:
            self.sku = self.generate_sku()
            super().save(update_fields=["sku"])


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
    """
    A bundle/combination of different product variants.
    Can be a supplier curated kit (fournisseur filled) 
    or a store curated dropship bundle (fournisseur null).
    """
    name = models.CharField(max_length=255)
    slug = models.SlugField(unique=True, blank=True, null=True)
    description = models.TextField(blank=True)
    
    # Image for the bundle itself
    image = models.ImageField(upload_to="gammes/", blank=True, null=True)
    
    # The specific variants included in this bundle
    variants = models.ManyToManyField(
        ProductVariant, 
        related_name="gammes",
        blank=True
    )
    
    # Special price for the bundle (usually cheaper than sum of parts)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    
    # If filled, this is a "Supplier Kit". If null, it's a "Store Kit".
    fournisseur = models.ForeignKey(
        Fournisseur,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="gammes",
        verbose_name="Curated by (Optional)"
    )

    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = "Gamme de Produit (Bundle)"
        verbose_name_plural = "Gammes de Produit"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name
    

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

class Order(TimeStampedModel):
    """Main order model"""
    order_number = models.CharField(max_length=50, unique=True, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="orders", null=True, blank=True)
    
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
    tax = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    
    # Additional Information
    notes = models.TextField(blank=True, help_text="Notes de la commande")
    tracking_number = models.CharField(max_length=100, blank=True)
    
    # Timestamps
    paid_at = models.DateTimeField(null=True, blank=True)
    shipped_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Commande"
        verbose_name_plural = "Commandes"
        ordering = ['-created_at']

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

    def sync_status_from_items(self):
        """Recompute the aggregate order status from its items' statuses.
        An order isn't Delivered/Shipped until ALL non-cancelled items reach
        that stage; it advances to Processing/Confirmed as soon as ANY item
        does; it's only Cancelled if EVERY item was cancelled."""
        statuses = list(self.items.values_list('status', flat=True))
        if not statuses:
            return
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
        if new_status == OrderStatus.SHIPPED and not self.shipped_at:
            self.shipped_at = timezone.now()
            update_fields.append('shipped_at')
        self.save(update_fields=update_fields)

    def calculate_totals(self):
        """Calculate order totals based on items"""
        self.subtotal = sum(item.line_total for item in self.items.all())
        
        # Free shipping over 50,000 FCFA
        if self.subtotal >= 50000:
            self.shipping_cost = 0
        else:
            self.shipping_cost = 2500  # Default shipping cost
        
        # Calculate total
        self.total = self.subtotal + self.shipping_cost + self.tax - self.discount
        self.save()

class OrderItem(TimeStampedModel):
    """Individual items in an order"""
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="order_items")
    variant = models.ForeignKey(ProductVariant, on_delete=models.CASCADE, null=True, blank=True, related_name="order_items")
    
    # Store product details at time of purchase (in case product changes later)
    product_name = models.CharField(max_length=200)
    product_sku = models.CharField(max_length=100, blank=True)
    variant_details = models.CharField(max_length=200, blank=True)  # e.g., "Size: L, Color: Blue"
    
    # Pricing
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    line_total = models.DecimalField(max_digits=10, decimal_places=2, editable=False)

    # Per-item fulfillment status: an Order can mix items from several
    # vendors, so each vendor tracks only their own lines independently.
    # Order.status is derived from these (see Order.sync_status_from_items).
    status = models.CharField(max_length=20, choices=OrderStatus.choices, default=OrderStatus.PENDING)

    class Meta:
        verbose_name = "Article de commande"
        verbose_name_plural = "Articles de commande"

    def save(self, *args, **kwargs):
        # Calculate line total
        self.line_total = self.unit_price * self.quantity
        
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
        if self.subtotal >= 50000:
            return Decimal('0.00')
        return Decimal('2500.00')
    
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
            return self.variant.promo_price or self.variant.price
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
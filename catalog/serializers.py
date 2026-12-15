from decimal import Decimal
from django.db import transaction
from rest_framework import serializers
from .models import (
    Category, Product, ProductVariant, Location, normalize_barcode,
    Fournisseur, GammeDeProduit, Cart, CartItem, Order, OrderChannel, OrderItem,
    Unit, ProductAttribute, ProductAttributeValue, ProductImage, ProductVideo,
    Expense, MarketingImage,
)
from vendors.serializers import VendorPublicSerializer


def _is_real_image(field):
    """Faux pour un champ vide ou resté sur l'image par défaut du modèle
    (« product-default.png ») : ce n'est pas une vraie photo du produit."""
    return bool(field) and "product-default" not in str(field.name or "")


def resolve_product_image(product, request):
    """Shared fallback chain: the product's own image, then the first photo of
    its gallery, then a variant's image, then the category's image, then a
    default placeholder. Used by both the full ProductSerializer and the
    lightweight suggestion one so they never drift apart.

    La galerie passe avant les variantes : la plupart des boutiques ajoutent
    leurs photos dans la galerie et laissent l'image principale vide, ce qui
    donnait une vignette vide dans le panier et sur les cartes produits."""
    def url(f):
        return request.build_absolute_uri(f.url) if request else None

    if _is_real_image(product.image):
        return url(product.image)
    gallery = sorted(product.images.all(), key=lambda i: (i.position, i.created_at))
    first = next((g for g in gallery if _is_real_image(g.image)), None)
    if first:
        return url(first.image)
    for variant in product.variants.all():
        if _is_real_image(variant.image):
            return url(variant.image)
    if product.category and product.category.image:
        return url(product.category.image)
    if request:
        return request.build_absolute_uri('/images/default-product.png')
    return None


class FournisseurSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True) # ✅ Rename ID
    
    class Meta:
        model = Fournisseur
        fields = ['pkId', 'name', 'slug', 'logo', 'website', 'description']

class CategorySerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True) # ✅ Rename ID
    parent_pkId = serializers.PrimaryKeyRelatedField(
        source='parent', queryset=Category.objects.all(),
        required=False, allow_null=True, write_only=True,
    )
    parent = serializers.PrimaryKeyRelatedField(read_only=True)
    level = serializers.IntegerField(read_only=True)

    class Meta:
        model = Category
        fields = ['pkId', 'name', 'slug', 'description', 'image', 'is_active',
                  'parent', 'parent_pkId', 'level']

    def validate(self, attrs):
        parent = attrs.get('parent', getattr(self.instance, 'parent', None))
        if parent:
            if self.instance and parent.id == self.instance.id:
                raise serializers.ValidationError({'parent_pkId': "Une catégorie ne peut pas être son propre parent."})
            if parent.level >= 2:
                raise serializers.ValidationError({'parent_pkId': "3 niveaux maximum."})
        return attrs

# catalog/serializers.py
class CategoryTreeSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    children = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ['pkId', 'name', 'slug', 'description', 'image', 'children']

    def get_image(self, obj):
        if obj.image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.image.url)
            return obj.image.url
        return None

    def get_children(self, obj):
        # Check if we should return children (for immediate children only)
        no_children = self.context.get('no_children', False)
        if no_children:
            return []  # Return empty array to stop recursion
        
        children_qs = Category.objects.filter(parent=obj, is_active=True)
        # If we want only one level, pass no_children=True
        only_immediate = self.context.get('only_immediate', False)
        if only_immediate:
            # Serialize children but tell them not to include their own children
            context = self.context.copy()
            context['no_children'] = True
            return CategoryTreeSerializer(children_qs, many=True, context=context).data
        
        # Full recursive serialization
        return CategoryTreeSerializer(children_qs, many=True, context=self.context).data

    
class UnitSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)

    class Meta:
        model = Unit
        fields = ['pkId', 'name', 'abbreviation']


class ProductAttributeValueSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    attribute_pkId = serializers.UUIDField(write_only=True)
    attribute_name = serializers.CharField(source='attribute.name', read_only=True)

    class Meta:
        model = ProductAttributeValue
        fields = ['pkId', 'value', 'attribute_pkId', 'attribute_name']

    def create(self, validated_data):
        attribute_id = validated_data.pop('attribute_pkId')
        try:
            attribute = ProductAttribute.objects.get(id=attribute_id)
        except ProductAttribute.DoesNotExist:
            raise serializers.ValidationError({"attribute_pkId": "Attribut introuvable."})
        return ProductAttributeValue.objects.create(attribute=attribute, **validated_data)


class ProductAttributeSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    values = ProductAttributeValueSerializer(many=True, read_only=True)

    class Meta:
        model = ProductAttribute
        fields = ['pkId', 'name', 'values']


class ProductImageSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    product_pkId = serializers.UUIDField(write_only=True, required=False)

    class Meta:
        model = ProductImage
        fields = ['pkId', 'image', 'position', 'product_pkId']

    def create(self, validated_data):
        # The view already resolves+validates ownership of `product` and passes
        # it via serializer.save(product=product) — prefer that over re-resolving
        # product_pkId ourselves, since passing both would collide as duplicate
        # keyword arguments to ProductImage.objects.create().
        product_id = validated_data.pop('product_pkId', None)
        product = validated_data.pop('product', None)
        if product is None:
            if not product_id:
                raise serializers.ValidationError({"product_pkId": "Ce champ est requis."})
            try:
                product = Product.objects.get(id=product_id)
            except Product.DoesNotExist:
                raise serializers.ValidationError({"product_pkId": "Product not found."})
        return ProductImage.objects.create(product=product, **validated_data)


class ProductVideoSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    product_pkId = serializers.UUIDField(write_only=True, required=False)

    # Texte libre : le vendeur colle souvent le texte de partage de
    # l'application, pas seulement l'URL. Le lien complet est extrait ici.
    tiktok_url = serializers.CharField(max_length=1000)

    class Meta:
        model = ProductVideo
        fields = ['pkId', 'tiktok_url', 'position', 'product_pkId']

    def validate_tiktok_url(self, value):
        from catalog.services.tiktok import TikTokLinkError, normalize_tiktok_url

        try:
            return normalize_tiktok_url(value)
        except TikTokLinkError as e:
            raise serializers.ValidationError(str(e))

    def create(self, validated_data):
        product_id = validated_data.pop('product_pkId', None)
        product = validated_data.pop('product', None)
        if product is None:
            if not product_id:
                raise serializers.ValidationError({"product_pkId": "Ce champ est requis."})
            try:
                product = Product.objects.get(id=product_id)
            except Product.DoesNotExist:
                raise serializers.ValidationError({"product_pkId": "Product not found."})
        return ProductVideo.objects.create(product=product, **validated_data)


class MarketingImageSerializer(serializers.ModelSerializer):
    # `image` carries the uploaded file on write, same as any ModelSerializer
    # ImageField; `image_url` is the absolute URL the frontend actually
    # needs back, since a WhatsApp send requires a publicly reachable link,
    # not the bare /media/... path a plain ImageField would serialize.
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = MarketingImage
        fields = ['id', 'image', 'image_url', 'created_at']
        read_only_fields = ['id', 'created_at']
        extra_kwargs = {'image': {'write_only': True}}

    def get_image_url(self, obj):
        request = self.context.get('request')
        return request.build_absolute_uri(obj.image.url) if request else obj.image.url


class LocationSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    parent_pkId = serializers.UUIDField(write_only=True, required=False, allow_null=True)
    parent = serializers.SerializerMethodField()
    has_children = serializers.SerializerMethodField()
    variant_count = serializers.SerializerMethodField()

    class Meta:
        model = Location
        fields = ['pkId', 'name', 'parent', 'parent_pkId', 'has_children', 'variant_count']

    def get_parent(self, obj):
        if not obj.parent_id:
            return None
        return {'pkId': str(obj.parent_id), 'name': obj.parent.name}

    def get_has_children(self, obj):
        return obj.children.exists()

    def get_variant_count(self, obj):
        return obj.variants.count()

    def _resolve_parent(self, validated_data, vendor):
        if 'parent_pkId' not in validated_data:
            return
        parent_id = validated_data.pop('parent_pkId')
        if parent_id is None:
            validated_data['parent'] = None
            return
        try:
            validated_data['parent'] = Location.objects.get(id=parent_id, vendor=vendor)
        except Location.DoesNotExist:
            raise serializers.ValidationError({"parent_pkId": "Emplacement parent introuvable."})

    def create(self, validated_data):
        # vendor is injected by the view (perform_create), already present
        # in validated_data by the time DRF calls this.
        self._resolve_parent(validated_data, validated_data.get('vendor'))
        return Location.objects.create(**validated_data)

    def update(self, instance, validated_data):
        self._resolve_parent(validated_data, instance.vendor)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        return instance


def clean_barcode(value, exclude_pk=None):
    """Code-barres saisi ou scanné : normalisé (clavier AZERTY), vide → None,
    refusé s'il appartient déjà à une autre variante.

    Une chaîne vide (champ effacé) doit devenir None, pas "" : la colonne est
    unique=True et Postgres traite "" comme une vraie valeur, qui entrerait en
    collision, contrairement à NULL. Un champ effacé retombe sur la génération
    automatique au prochain enregistrement."""
    value = normalize_barcode(value)
    if not value:
        return None
    qs = ProductVariant.objects.filter(barcode=value)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise serializers.ValidationError("Ce code-barres est déjà utilisé par un autre produit.")
    return value


class NewProductVariantSerializer(serializers.Serializer):
    """Prix, stock et code-barres saisis avec un nouveau produit : ils sont
    validés avec lui et créés dans la même transaction."""
    price = serializers.DecimalField(max_digits=10, decimal_places=2)
    stock = serializers.IntegerField(min_value=0, default=0)
    barcode = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=13)

    def validate_price(self, value):
        if value <= 0:
            raise serializers.ValidationError("Le prix doit être supérieur à 0.")
        return value

    def validate_barcode(self, value):
        return clean_barcode(value)


class ProductVariantSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    image = serializers.SerializerMethodField()
    # Separate write channel targeting the same model field: the read side
    # needs to return an absolute URL (hence the SerializerMethodField above),
    # which DRF can't also accept file uploads through.
    image_upload = serializers.ImageField(source='image', write_only=True, required=False, allow_null=True)
    attribute_values = ProductAttributeValueSerializer(many=True, read_only=True)
    location = LocationSerializer(read_only=True)
    location_pkId = serializers.UUIDField(write_only=True, required=False, allow_null=True)

    # ✅ WRITE FIELD: Accept product_pkId on POST
    product_pkId = serializers.UUIDField(write_only=True, required=False)
    attribute_value_ids = serializers.ListField(
        child=serializers.UUIDField(), write_only=True, required=False
    )

    class Meta:
        model = ProductVariant
        fields = [
            'pkId', 'sku', 'barcode', 'price', 'promo_price', 'stock', 'size', 'color', 'location', 'location_pkId',
            'attribute_values', 'attribute_value_ids', 'image', 'image_upload', 'is_active', 'product_pkId',
        ]

    def get_image(self, obj):
        request = self.context.get('request')
        if obj.image and request:
            return request.build_absolute_uri(obj.image.url)
        return None

    def validate_barcode(self, value):
        return clean_barcode(value, exclude_pk=self.instance.pk if self.instance else None)

    def validate_price(self, value):
        if value is not None and value <= 0:
            raise serializers.ValidationError("Le prix doit être supérieur à 0.")
        return value

    def _set_attribute_values(self, instance, value_ids):
        values = ProductAttributeValue.objects.filter(id__in=value_ids)
        instance.attribute_values.set(values)

    def _resolve_location(self, validated_data):
        """location_pkId is write-only sentinel-free: absent means 'leave
        unchanged' (update) or 'none' (create); present-but-null clears it."""
        if 'location_pkId' not in validated_data:
            return
        location_id = validated_data.pop('location_pkId')
        if location_id is None:
            validated_data['location'] = None
            return
        try:
            validated_data['location'] = Location.objects.get(id=location_id)
        except Location.DoesNotExist:
            raise serializers.ValidationError({"location_pkId": "Emplacement introuvable."})

    # ✅ Handle the Create logic for ProductVariant
    def create(self, validated_data):
        value_ids = validated_data.pop('attribute_value_ids', None)
        product_id = validated_data.pop('product_pkId', None)
        product = validated_data.pop('product', None)
        self._resolve_location(validated_data)
        if product is None:
            if not product_id:
                raise serializers.ValidationError({"product_pkId": "Ce champ est requis."})
            try:
                # ✅ FIX: Query by 'id', not 'pkId'
                product = Product.objects.get(id=product_id)
            except Product.DoesNotExist:
                raise serializers.ValidationError("Product not found.")

        variant = ProductVariant.objects.create(product=product, **validated_data)
        if value_ids:
            self._set_attribute_values(variant, value_ids)
        return variant

    def update(self, instance, validated_data):
        value_ids = validated_data.pop('attribute_value_ids', None)
        validated_data.pop('product_pkId', None)
        self._resolve_location(validated_data)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if value_ids is not None:
            self._set_attribute_values(instance, value_ids)
        return instance

class ProductSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)

    # Nested serializers for Reading
    variants = ProductVariantSerializer(many=True, read_only=True)
    category = CategorySerializer(read_only=True)
    fournisseur = FournisseurSerializer(read_only=True)
    vendor = VendorPublicSerializer(read_only=True)
    unit = UnitSerializer(read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    videos = ProductVideoSerializer(many=True, read_only=True)

    min_price = serializers.ReadOnlyField()
    image = serializers.SerializerMethodField()

    # ✅ WRITE FIELDS: Accept IDs on POST
    category_pkId = serializers.UUIDField(write_only=True)
    fournisseur_pkId = serializers.UUIDField(write_only=True, required=False)
    unit_pkId = serializers.UUIDField(write_only=True, required=False, allow_null=True)
    # Prix, stock et code-barres d'un produit simple, créés avec lui (voir create).
    default_variant = NewProductVariantSerializer(write_only=True, required=False)

    class Meta:
        model = Product
        fields = [
            'pkId', 'name', 'slug', 'description', 'ingredients', 'sku', 'product_type',
            'fournisseur', 'category', 'vendor', 'unit', 'images', 'videos', 'variants',
            'min_price', 'image', 'created_at',
            'category_pkId', 'fournisseur_pkId', 'unit_pkId', 'default_variant',
            'is_new', 'is_best_seller', 'is_gamme', 'is_active', 'is_archived', 'stock'
        ]

        extra_kwargs = {'id': {'write_only': True}}

    def get_image(self, obj):
        return resolve_product_image(obj, self.context.get('request'))

    def validate_description(self, value):
        # Rich text from the Tiptap editor — keep only allow-listed formatting
        # tags, drop everything else (defense in depth; the front-end also
        # sanitizes on render).
        from .sanitize import sanitize_rich_text
        return sanitize_rich_text(value)

    # ✅ Handle the Create logic for Product
    def create(self, validated_data):
        # Produit et variante dans la même transaction : si la variante
        # échoue, aucun produit sans prix ne reste derrière.
        default_variant = validated_data.pop('default_variant', None)
        with transaction.atomic():
            product = self._create_product(validated_data)
            if default_variant:
                ProductVariant.objects.create(product=product, **default_variant)
        return product

    def _create_product(self, validated_data):
        category_id = validated_data.pop('category_pkId')
        fournisseur_id = validated_data.pop('fournisseur_pkId', None)
        unit_id = validated_data.pop('unit_pkId', None)

        try:
            # ✅ FIX: Query by 'id', not 'pkId'
            category = Category.objects.get(id=category_id)
        except Category.DoesNotExist:
            raise serializers.ValidationError("Category not found.")

        fournisseur = None
        if fournisseur_id:
            try:
                # ✅ FIX: Query by 'id', not 'pkId'
                fournisseur = Fournisseur.objects.get(id=fournisseur_id)
            except Fournisseur.DoesNotExist:
                pass

        unit = None
        if unit_id:
            try:
                unit = Unit.objects.get(id=unit_id)
            except Unit.DoesNotExist:
                pass

        return Product.objects.create(category=category, fournisseur=fournisseur, unit=unit, **validated_data)

    def update(self, instance, validated_data):
        validated_data.pop('default_variant', None)  # création seulement
        category_id = validated_data.pop('category_pkId', None)
        if category_id:
            try:
                instance.category = Category.objects.get(id=category_id)
            except Category.DoesNotExist:
                raise serializers.ValidationError({"category_pkId": "Category not found."})

        fournisseur_id = validated_data.pop('fournisseur_pkId', None)
        if fournisseur_id:
            try:
                instance.fournisseur = Fournisseur.objects.get(id=fournisseur_id)
            except Fournisseur.DoesNotExist:
                pass

        if 'unit_pkId' in validated_data:
            unit_id = validated_data.pop('unit_pkId')
            if unit_id:
                try:
                    instance.unit = Unit.objects.get(id=unit_id)
                except Unit.DoesNotExist:
                    pass
            else:
                instance.unit = None

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        return instance


class ProductSuggestionSerializer(serializers.ModelSerializer):
    """Minimal shape for the search-as-you-type dropdown — just enough to
    render a row (thumbnail, name, price) and link to the product. Deliberately
    not ProductSerializer: no nested variants/images/videos/vendor payload,
    since this fires on every keystroke and needs to stay fast."""
    min_price = serializers.ReadOnlyField()
    image = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ['name', 'slug', 'min_price', 'image']

    def get_image(self, obj):
        return resolve_product_image(obj, self.context.get('request'))


 # serializers.py - ADD THESE

class CartItemSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    product = ProductSerializer(read_only=True)
    variant = ProductVariantSerializer(read_only=True)
    unit_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    line_total = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    variant_display = serializers.CharField(read_only=True)
    
    class Meta:
        model = CartItem
        fields = [
            'pkId', 'product', 'variant', 'quantity',
            'unit_price', 'line_total', 'variant_display', 'created_at'
        ]

class CartSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    items = CartItemSerializer(many=True, read_only=True)
    total_items = serializers.IntegerField(read_only=True)
    subtotal = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    shipping_cost = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    total = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    
    class Meta:
        model = Cart
        fields = [
            'pkId', 'items', 'total_items', 'subtotal',
            'shipping_cost', 'total', 'created_at', 'updated_at'
        ]

class OrderItemSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    class Meta:
        model = OrderItem
        fields = [
            'pkId', 'product', 'variant', 'product_name',
            'product_sku', 'variant_details', 'unit_price',
            'quantity', 'line_total', 'status', 'status_display'
        ]
        read_only_fields = ['line_total', 'product_name', 'product_sku', 'variant_details']

class OrderSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    items = OrderItemSerializer(many=True, read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    payment_status_display = serializers.CharField(source='get_payment_status_display', read_only=True)
    # Montant réellement demandé par Wave (produits + frais de paiement), pour
    # que la page de succès affiche ce que la cliente a vraiment payé.
    wave_fee = serializers.SerializerMethodField()
    wave_total = serializers.SerializerMethodField()

    def _wave_amounts(self, obj):
        from catalog.services.wave import checkout_amounts
        return checkout_amounts(obj.subtotal or 0)

    def get_wave_fee(self, obj):
        return self._wave_amounts(obj)[0]

    def get_wave_total(self, obj):
        return self._wave_amounts(obj)[1]

    class Meta:
        model = Order
        fields = [
            'pkId', 'order_number', 'customer_name', 'customer_email',
            'customer_phone', 'shipping_address', 'shipping_city',
            'shipping_region', 'shipping_postal_code', 'shipping_quartier',
            'status', 'status_display', 'payment_status', 'payment_status_display',
            'payment_method', 'subtotal', 'shipping_cost', 'shipping_cost_tbd', 'tax',
            'discount', 'total', 'notes', 'tracking_number',
            'items', 'created_at', 'updated_at', 'wave_fee', 'wave_total',
        ]
        read_only_fields = ['order_number', 'subtotal', 'shipping_cost', 'shipping_cost_tbd', 'total']

class VendorOrderItemSerializer(serializers.ModelSerializer):
    """A vendor's own line item within an order — never exposes another
    vendor's items, since VendorOrderSerializer pre-filters `items` before
    handing them to this serializer."""
    pkId = serializers.UUIDField(source='id', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = OrderItem
        fields = [
            'pkId', 'product', 'variant', 'product_name', 'product_sku',
            'variant_details', 'unit_price', 'quantity', 'discount_amount', 'line_total',
            'status', 'status_display',
        ]
        read_only_fields = fields


class VendorOrderSerializer(serializers.ModelSerializer):
    """Order view scoped to a vendor: only their own items and the portion
    of the total they're owed — deliberately excludes customer_email, the
    order's full pricing breakdown, notes, and tracking_number, since those
    describe the whole order's commercial picture, not just this vendor's
    slice of it.

    payment_status IS included (unlike those) — a shop owner needs to tell
    "has this actually been paid" apart from "has it been delivered": these
    are two independent tracks (e.g. a Wave order can be PAID well before
    DELIVERED; a cash-on-delivery order only becomes PAID the moment it's
    marked DELIVERED — see Order.sync_status_from_items). For a multi-vendor
    order this is the one real payment transaction for the whole order, not
    split per vendor, so exposing it as-is here is correct even though this
    serializer otherwise scopes everything else to one vendor's slice."""
    pkId = serializers.UUIDField(source='id', read_only=True)
    items = serializers.SerializerMethodField()
    vendor_total = serializers.SerializerMethodField()
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    channel_display = serializers.CharField(source='get_channel_display', read_only=True)
    payment_status_display = serializers.CharField(source='get_payment_status_display', read_only=True)
    payment_method_display = serializers.CharField(source='get_payment_method_display', read_only=True)

    class Meta:
        model = Order
        fields = [
            'pkId', 'order_number', 'customer_name', 'customer_phone',
            'shipping_address', 'shipping_city', 'shipping_region', 'shipping_quartier',
            'payment_method', 'payment_method_display', 'payment_status', 'payment_status_display',
            'status', 'status_display', 'channel', 'channel_display', 'created_at',
            'items', 'vendor_total',
        ]
        read_only_fields = fields

    def get_items(self, obj):
        vendor_ids = self.context['vendor_ids']
        items = [i for i in obj.items.all() if i.product.vendor_id in vendor_ids]
        return VendorOrderItemSerializer(items, many=True, context=self.context).data

    def get_vendor_total(self, obj):
        vendor_ids = self.context['vendor_ids']
        items_total = sum(
            (i.line_total for i in obj.items.all() if i.product.vendor_id in vendor_ids),
            Decimal('0'),
        )
        # A POS sale is always single-vendor by construction (pos_sale()
        # rejects any item that isn't the cashier's own product), so its
        # order.total already IS this vendor's full total — and unlike a
        # multi-vendor online order, it may carry a POS-applied discount
        # that a plain items-sum would silently ignore.
        if obj.channel == OrderChannel.POS:
            return obj.total
        return items_total


class OrderItemStatusSerializer(serializers.ModelSerializer):
    """Write serializer for the vendor order-item status-update endpoint —
    status is the only field a vendor may change on an OrderItem."""
    class Meta:
        model = OrderItem
        fields = ['status']


class GammeDeProduitSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    
    # Show details of variants in the bundle
    variants = ProductVariantSerializer(many=True, read_only=True)
    fournisseur = FournisseurSerializer(read_only=True)
    image = serializers.SerializerMethodField()

    class Meta:
        model = GammeDeProduit
        fields = ['pkId', 'name', 'slug', 'description', 'image', 'price', 'fournisseur', 'variants']
        extra_kwargs = {'id': {'write_only': True}}

    def get_image(self, obj):
        request = self.context.get('request')
        if obj.image and request:
            return request.build_absolute_uri(obj.image.url)
        # Fallback to first variant image if bundle has no image
        first_variant = obj.variants.first()
        if first_variant and request:
            return request.build_absolute_uri(first_variant.image.url)
        return None

# ── Gammes (vendor bundles) ─────────────────────────────────────────────────

class GammeProductMiniSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    min_price = serializers.ReadOnlyField()
    image = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ['pkId', 'name', 'slug', 'image', 'min_price']

    def get_image(self, obj):
        request = self.context.get('request')
        if obj.image and hasattr(obj.image, 'url'):
            return request.build_absolute_uri(obj.image.url) if request else obj.image.url
        return None


class GammeSelfSerializer(serializers.ModelSerializer):
    """A vendor reading / writing one of their own gammes."""
    pkId = serializers.UUIDField(source='id', read_only=True)
    products = GammeProductMiniSerializer(many=True, read_only=True)
    product_ids = serializers.PrimaryKeyRelatedField(
        source='products', queryset=Product.objects.all(), many=True, write_only=True, required=False,
    )
    effective_price = serializers.ReadOnlyField()
    components_total = serializers.ReadOnlyField()
    available_stock = serializers.ReadOnlyField()
    image = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model = GammeDeProduit
        fields = [
            'pkId', 'name', 'slug', 'description', 'image',
            'products', 'product_ids', 'price', 'promo_price',
            'show_on_boutique', 'is_active',
            'effective_price', 'components_total', 'available_stock',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['slug', 'created_at', 'updated_at']

    def validate(self, attrs):
        promo = attrs.get('promo_price', getattr(self.instance, 'promo_price', None))
        price = attrs.get('price', getattr(self.instance, 'price', None))
        if promo is not None and price is not None and promo >= price:
            raise serializers.ValidationError({'promo_price': "Le prix promo doit être inférieur au prix normal."})
        return attrs

    def validate_product_ids(self, value):
        vendor = self.context.get('gamme_vendor') or getattr(self.instance, 'vendor', None)
        if vendor:
            foreign = [p for p in value if p.vendor_id != vendor.id]
            if foreign:
                raise serializers.ValidationError("Une gamme ne peut contenir que vos propres produits.")
        if not value and not self.instance:
            raise serializers.ValidationError("Sélectionnez au moins un produit.")
        return value


class GammePublicSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    products = GammeProductMiniSerializer(many=True, read_only=True)
    effective_price = serializers.ReadOnlyField()
    components_total = serializers.ReadOnlyField()
    available_stock = serializers.ReadOnlyField()
    image = serializers.SerializerMethodField()
    vendor_name = serializers.CharField(source='vendor.name', read_only=True)
    vendor_slug = serializers.CharField(source='vendor.slug', read_only=True)

    class Meta:
        model = GammeDeProduit
        fields = [
            'pkId', 'name', 'slug', 'description', 'image',
            'vendor_name', 'vendor_slug', 'products',
            'price', 'promo_price', 'effective_price', 'components_total', 'available_stock',
        ]

    def get_image(self, obj):
        request = self.context.get('request')
        if obj.image and hasattr(obj.image, 'url'):
            return request.build_absolute_uri(obj.image.url) if request else obj.image.url
        first = obj.products.first()
        if first and first.image and hasattr(first.image, 'url'):
            return request.build_absolute_uri(first.image.url) if request else first.image.url
        return None


class ExpenseSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    staff_member_name = serializers.SerializerMethodField()

    class Meta:
        model = Expense
        fields = [
            'pkId', 'vendor', 'category', 'label', 'amount', 'date', 'notes',
            'payment_method', 'staff_member', 'staff_member_name',
            'recurrence', 'next_due_date', 'is_active', 'generated_from',
            'created_at',
        ]
        read_only_fields = ['generated_from', 'created_at']

    def get_staff_member_name(self, obj):
        if not obj.staff_member:
            return None
        u = obj.staff_member.user
        name = f"{u.first_name} {u.last_name}".strip()
        return name or u.username

    def validate(self, data):
        recurrence = data.get('recurrence', getattr(self.instance, 'recurrence', None))
        next_due_date = data.get('next_due_date', getattr(self.instance, 'next_due_date', None))
        from .models import ExpenseRecurrence
        if recurrence and recurrence != ExpenseRecurrence.NONE and not next_due_date:
            raise serializers.ValidationError(
                {'next_due_date': "Requis pour une dépense récurrente."}
            )
        return data

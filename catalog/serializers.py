from decimal import Decimal
from rest_framework import serializers
from .models import (
    Category, Product, ProductVariant,
    Fournisseur, GammeDeProduit, Cart, CartItem, Order, OrderItem,
    Unit, ProductAttribute, ProductAttributeValue, ProductImage, ProductVideo,
)
from vendors.serializers import VendorPublicSerializer

class FournisseurSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True) # ✅ Rename ID
    
    class Meta:
        model = Fournisseur
        fields = ['pkId', 'name', 'slug', 'logo', 'website', 'description']

class CategorySerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True) # ✅ Rename ID
    
    class Meta:
        model = Category
        fields = ['pkId', 'name', 'slug', 'description', 'image', 'is_active']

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

    class Meta:
        model = ProductVideo
        fields = ['pkId', 'tiktok_url', 'position', 'product_pkId']

    def validate_tiktok_url(self, value):
        if 'tiktok.com' not in value.lower():
            raise serializers.ValidationError("Ce lien ne semble pas être une URL TikTok.")
        return value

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


class ProductVariantSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    image = serializers.SerializerMethodField()
    # Separate write channel targeting the same model field: the read side
    # needs to return an absolute URL (hence the SerializerMethodField above),
    # which DRF can't also accept file uploads through.
    image_upload = serializers.ImageField(source='image', write_only=True, required=False, allow_null=True)
    attribute_values = ProductAttributeValueSerializer(many=True, read_only=True)

    # ✅ WRITE FIELD: Accept product_pkId on POST
    product_pkId = serializers.UUIDField(write_only=True, required=False)
    attribute_value_ids = serializers.ListField(
        child=serializers.UUIDField(), write_only=True, required=False
    )

    class Meta:
        model = ProductVariant
        fields = [
            'pkId', 'sku', 'price', 'promo_price', 'stock', 'size', 'color',
            'attribute_values', 'attribute_value_ids', 'image', 'image_upload', 'is_active', 'product_pkId',
        ]

    def get_image(self, obj):
        request = self.context.get('request')
        if obj.image and request:
            return request.build_absolute_uri(obj.image.url)
        return None

    def _set_attribute_values(self, instance, value_ids):
        values = ProductAttributeValue.objects.filter(id__in=value_ids)
        instance.attribute_values.set(values)

    # ✅ Handle the Create logic for ProductVariant
    def create(self, validated_data):
        value_ids = validated_data.pop('attribute_value_ids', None)
        product_id = validated_data.pop('product_pkId', None)
        product = validated_data.pop('product', None)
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

    class Meta:
        model = Product
        fields = [
            'pkId', 'name', 'slug', 'description', 'ingredients', 'sku', 'product_type',
            'fournisseur', 'category', 'vendor', 'unit', 'images', 'videos', 'variants',
            'min_price', 'image', 'created_at',
            'category_pkId', 'fournisseur_pkId', 'unit_pkId',
            'is_new', 'is_best_seller', 'is_gamme', 'is_active', 'stock'
        ]

        extra_kwargs = {'id': {'write_only': True}}

    def get_image(self, obj):
        # Strategy 1: Check variants with images
        if obj.image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.image.url)
        variant_with_image = obj.variants.filter(image__isnull=False).first()
        if variant_with_image and variant_with_image.image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(variant_with_image.image.url)
        
        # Strategy 2: Check category image
        if obj.category and obj.category.image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.category.image.url)
        
        # Strategy 3: Use a default placeholder
        request = self.context.get('request')
        if request:
            print("we are returning default image for product:", obj.name)
            # Return a default image URL
            return request.build_absolute_uri('/images/default-product.png')
        

    # ✅ Handle the Create logic for Product
    def create(self, validated_data):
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
    
    class Meta:
        model = Order
        fields = [
            'pkId', 'order_number', 'customer_name', 'customer_email',
            'customer_phone', 'shipping_address', 'shipping_city',
            'shipping_region', 'shipping_postal_code', 'shipping_quartier',
            'status', 'status_display', 'payment_status', 'payment_status_display',
            'payment_method', 'subtotal', 'shipping_cost', 'tax',
            'discount', 'total', 'notes', 'tracking_number',
            'items', 'created_at', 'updated_at'
        ]
        read_only_fields = ['order_number', 'subtotal', 'total']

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
            'variant_details', 'unit_price', 'quantity', 'line_total',
            'status', 'status_display',
        ]
        read_only_fields = fields


class VendorOrderSerializer(serializers.ModelSerializer):
    """Order view scoped to a vendor: only their own items and the portion
    of the total they're owed — deliberately excludes customer_email, the
    order's full pricing breakdown, notes, tracking_number and
    payment_status, since those describe the whole order's commercial
    picture, not just this vendor's slice of it."""
    pkId = serializers.UUIDField(source='id', read_only=True)
    items = serializers.SerializerMethodField()
    vendor_total = serializers.SerializerMethodField()
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = Order
        fields = [
            'pkId', 'order_number', 'customer_name', 'customer_phone',
            'shipping_address', 'shipping_city', 'shipping_region', 'shipping_quartier',
            'payment_method', 'status', 'status_display', 'created_at',
            'items', 'vendor_total',
        ]
        read_only_fields = fields

    def get_items(self, obj):
        vendor_ids = self.context['vendor_ids']
        items = [i for i in obj.items.all() if i.product.vendor_id in vendor_ids]
        return VendorOrderItemSerializer(items, many=True, context=self.context).data

    def get_vendor_total(self, obj):
        vendor_ids = self.context['vendor_ids']
        total = sum(
            (i.line_total for i in obj.items.all() if i.product.vendor_id in vendor_ids),
            Decimal('0'),
        )
        return total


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
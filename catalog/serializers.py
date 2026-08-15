from rest_framework import serializers
from .models import (
    Category, Product, ProductVariant, 
    Fournisseur, GammeDeProduit, Cart, CartItem, Order, OrderItem
)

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

    
class ProductVariantSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    image = serializers.SerializerMethodField()
    
    # ✅ WRITE FIELD: Accept product_pkId on POST
    product_pkId = serializers.UUIDField(write_only=True)

    class Meta:
        model = ProductVariant
        fields = ['pkId', 'sku', 'price', 'promo_price', 'stock', 'size', 'color', 'image', 'product_pkId']

    def get_image(self, obj):
        request = self.context.get('request')
        if obj.image and request:
            return request.build_absolute_uri(obj.image.url)
        return None

    # ✅ Handle the Create logic for ProductVariant
    def create(self, validated_data):
        product_id = validated_data.pop('product_pkId')
        try:
            # ✅ FIX: Query by 'id', not 'pkId'
            product = Product.objects.get(id=product_id)
        except Product.DoesNotExist:
            raise serializers.ValidationError("Product not found.")
        
        return ProductVariant.objects.create(product=product, **validated_data)

# serializers.py
from rest_framework import serializers
from .models import Order

class OrderCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = [
            'customer_name', 'customer_phone', 'customer_email',
            'shipping_address', 'shipping_city', 'shipping_region',
            'payment_method', 'notes', 'subtotal', 'shipping_cost', 'total'
        ]
        extra_kwargs = {
            'customer_email': {'required': False, 'allow_blank': True},
            'shipping_address': {'required': False, 'default': 'À confirmer'},
            'shipping_city': {'required': False, 'default': 'Dakar'},
            'shipping_region': {'required': False, 'default': 'Dakar'},
            'notes': {'required': False, 'allow_blank': True},
            'subtotal': {'required': False},
            'shipping_cost': {'required': False},
            'total': {'required': False},
        }
    
    def validate_payment_method(self, value):
        valid_methods = ['CASH', 'ORANGE_MONEY', 'WAVE', 'FREEMONEY']
        if value not in valid_methods:
            raise serializers.ValidationError("Mode de paiement invalide")
        return value
    
    def validate_customer_phone(self, value):
        # Basic Senegal phone validation
        import re
        if not re.match(r'^(77|78|76|70|75|33|71)[0-9]{7}$', value.replace(' ', '')):
            raise serializers.ValidationError("Numéro de téléphone invalide")
        return value

class ProductSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    
    # Nested serializers for Reading
    variants = ProductVariantSerializer(many=True, read_only=True)
    category = CategorySerializer(read_only=True)
    fournisseur = FournisseurSerializer(read_only=True)
    
    min_price = serializers.ReadOnlyField()
    image = serializers.SerializerMethodField()

    # ✅ WRITE FIELDS: Accept IDs on POST
    category_pkId = serializers.UUIDField(write_only=True)
    fournisseur_pkId = serializers.UUIDField(write_only=True, required=False)

    class Meta:
        model = Product
        fields = [
            'pkId', 'name', 'slug', 'description', 'ingredients', 
            'fournisseur', 'category', 'variants', 'min_price', 'image', 'created_at',
            'category_pkId', 'fournisseur_pkId', 'is_new', 'is_best_seller', 'is_gamme',
            'stock'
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
                print("Fournisseur found:", fournisseur)
            except Fournisseur.DoesNotExist:
                pass
        
        return Product.objects.create(category=category, fournisseur=fournisseur, **validated_data)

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
    class Meta:
        model = OrderItem
        fields = [
            'pkId', 'product', 'variant', 'product_name',
            'product_sku', 'variant_details', 'unit_price',
            'quantity', 'line_total'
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
            'shipping_region', 'shipping_postal_code',
            'status', 'status_display', 'payment_status', 'payment_status_display',
            'payment_method', 'subtotal', 'shipping_cost', 'tax',
            'discount', 'total', 'notes', 'tracking_number',
            'items', 'created_at', 'updated_at'
        ]
        read_only_fields = ['order_number', 'subtotal', 'total']

class OrderCreateSerializer(serializers.ModelSerializer):
    """Serializer for creating orders"""
    class Meta:
        model = Order
        fields = [
            'customer_name', 'customer_email', 'customer_phone',
            'shipping_address', 'shipping_city', 'shipping_region',
            'shipping_postal_code', 'payment_method', 'notes'
        ]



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
from rest_framework import serializers
from .models import Cart, CartItem
from catalog.serializers import ProductVariantSerializer

class CartItemSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    variant = ProductVariantSerializer(read_only=True)
    
    # For POST/PUT: Next.js sends the variant UUID
    variant_pkId = serializers.UUIDField(write_only=True)
    
    # Computed field for convenience
    subtotal = serializers.ReadOnlyField()

    class Meta:
        model = CartItem
        fields = ['pkId', 'variant', 'variant_pkId', 'quantity', 'subtotal']

class CartSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    items = CartItemSerializer(many=True, read_only=True)
    
    # Read-only calculated fields
    total_price = serializers.ReadOnlyField()
    total_items = serializers.ReadOnlyField()

    class Meta:
        model = Cart
        fields = ['pkId', 'session_key', 'items', 'total_price', 'total_items', 'created_at']
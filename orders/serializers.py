from rest_framework import serializers
from .models import Order, OrderItem
from catalog.models import ProductVariant
from catalog.serializers import ProductVariantSerializer

class OrderItemSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    
    # Read-only for GET requests (shows full details)
    variant = ProductVariantSerializer(read_only=True)
    
    # Write-only for POST requests (Next.js sends the UUID of the variant)
    variant_pkId = serializers.UUIDField(write_only=True)

    class Meta:
        model = OrderItem
        fields = ['pkId', 'variant', 'variant_pkId', 'product_name', 'sku', 'price', 'quantity']

class OrderSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source='id', read_only=True)
    items = OrderItemSerializer(many=True) # Nested items

    class Meta:
        model = Order
        fields = [
            'pkId', 'order_number', 'session_key', 'full_name', 'phone', 
            'total', 'payment_status', 'payment_method', 'transaction_id', 
            'created_at', 'items'
        ]
        read_only_fields = ['total', 'payment_status', 'transaction_id', 'order_number']

    def create(self, validated_data):
        items_data = validated_data.pop('items')
        order = Order.objects.create(**validated_data)
        
        total_amount = 0

        for item_data in items_data:
            variant_pkId = item_data.pop('variant_pkId')
            
            try:
                # Fetch the variant by UUID
                variant = ProductVariant.objects.get(pkId=variant_pkId)
                
                # ✅ SECURITY & STOCK CHECK
                if variant.stock < item_data['quantity']:
                    raise serializers.ValidationError(
                        f"Not enough stock for {variant.product.name}. Available: {variant.stock}"
                    )
                
                # ✅ SECURITY: Use price from DB, not from request (prevent price tampering)
                current_price = variant.price
                if variant.promo_price:
                    current_price = variant.promo_price

                # Create Order Item
                order_item = OrderItem.objects.create(
                    order=order,
                    variant=variant,
                    # Snapshot data at time of purchase
                    product_name=variant.product.name,
                    sku=variant.sku,
                    price=current_price,
                    **item_data
                )
                
                total_amount += order_item.subtotal()
                
                # ✅ STOCK MANAGEMENT
                variant.stock -= item_data['quantity']
                variant.save()

            except ProductVariant.DoesNotExist:
                raise serializers.ValidationError(f"Variant with ID {variant_pkId} does not exist.")

        # Update Order Total
        order.total = total_amount
        order.save()
        
        return order
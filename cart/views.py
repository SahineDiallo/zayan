from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from django.shortcuts import get_object_or_404

from .models import Cart, CartItem
from .serializers import CartSerializer, CartItemSerializer
from catalog.models import ProductVariant


def get_cart_from_request(request):
    """
    Helper to get Cart from the 'X-Cart-ID' header sent by Next.js.
    If not found, creates a new one and (theoretically) returns it 
    so Next.js can save the new ID. 
    For safety in GET requests, we usually 404, for POST we Create.
    """
    cart_id = request.headers.get('X-Cart-ID')
    if cart_id:
        try:
            return Cart.objects.get(session_key=cart_id)
        except Cart.DoesNotExist:
            pass
    return None


class CartViewSet(viewsets.ViewSet):
    """
    Handles the 'Current User's Cart'.
    Since we don't use Auth, we use X-Cart-ID header.
    """
    permission_classes = [AllowAny]

    def list(self, request):
        """
        GET /api/cart/
        Returns the cart for the ID in the header.
        """
        cart = get_cart_from_request(request)
        if not cart:
            # If no header or cart doesn't exist, return empty/404 or create empty
            # Let's return an empty representation for simplicity
            return Response({"detail": "No cart found. Send valid X-Cart-ID header."}, status=404)
        
        serializer = CartSerializer(cart)
        return Response(serializer.data)

    def create(self, request):
        """
        POST /api/cart/
        Creates a NEW cart (if lost) or retrieves existing.
        """
        cart = get_cart_from_request(request)
        if not cart:
            cart = Cart.objects.create()
        
        serializer = CartSerializer(cart)
        # In a real scenario, you might want to send this new ID back 
        # so Next.js updates its localStorage if it was a guess.
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'], url_path='add')
    def add_item(self, request):
        """
        POST /api/cart/add/
        Body: { "variant_pkId": "uuid", "quantity": 1 }
        """
        cart = get_cart_from_request(request)
        
        # Auto-create cart if adding items to a non-existent cart context
        if not cart:
            cart = Cart.objects.create()

        variant_pkId = request.data.get('variant_pkId')
        quantity = int(request.data.get('quantity', 1))

        try:
            variant = ProductVariant.objects.get(pkId=variant_pkId)
        except ProductVariant.DoesNotExist:
            return Response({"error": "Variant not found"}, status=status.HTTP_404_NOT_FOUND)

        if quantity > variant.stock:
             return Response({"error": "Not enough stock"}, status=status.HTTP_400_BAD_REQUEST)

        # Update or Create
        item, created = CartItem.objects.get_or_create(
            cart=cart,
            variant=variant,
            defaults={'quantity': quantity}
        )

        if not created:
            item.quantity += quantity
            item.save()

        serializer = CartSerializer(cart)
        return Response(serializer.data)

    @action(detail=False, methods=['patch'], url_path='update-item')
    def update_item(self, request):
        """
        PATCH /api/cart/update-item/
        Body: { "item_pkId": "uuid", "quantity": 2 }
        """
        cart = get_cart_from_request(request)
        if not cart:
            return Response({"error": "Cart not found"}, status=404)

        item_pkId = request.data.get('item_pkId')
        quantity = int(request.data.get('quantity', 1))

        try:
            item = CartItem.objects.get(pkId=item_pkId, cart=cart)
            if quantity <= 0:
                item.delete()
            else:
                item.quantity = quantity
                item.save()
        except CartItem.DoesNotExist:
            return Response({"error": "Item not found in cart"}, status=404)

        serializer = CartSerializer(cart)
        return Response(serializer.data)

    @action(detail=False, methods=['delete'], url_path='clear')
    def clear(self, request):
        """
        DELETE /api/cart/clear/
        """
        cart = get_cart_from_request(request)
        if cart:
            cart.items.all().delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from django.db import transaction

from .models import Order
from .serializers import OrderSerializer
# from notifications.sms import send_order_confirmation  # Uncomment when ready

class OrderViewSet(viewsets.ModelViewSet):
    """
    API ViewSet for Order Management.
    
    Architecture:
    - No Authentication (AllowAny).
    - Expects 'items' array directly in the POST body (Next.js manages the cart).
    """
    
    queryset = Order.objects.all().prefetch_related('items__variant')
    serializer_class = OrderSerializer
    permission_classes = [AllowAny]
    # Limit methods to only what we need
    http_method_names = ['post', 'get', 'head', 'options'] 
    
    # Use 'order_number' or 'pkId' for lookups
    lookup_field = 'order_number'

    def create(self, request, *args, **kwargs):
        """
        Creates a new Order.
        Replaces 'CreateOrderAPIView'.
        Next.js sends: { full_name, phone, payment_method, items: [...] }
        """
        serializer = self.get_serializer(data=request.data)
        
        # The serializer handles stock checks, price calculation, and item creation
        serializer.is_valid(raise_exception=True)
        
        # Save the order (atomic transaction is handled inside serializer save or explicit here)
        # We explicitly use atomic here to be safe
        with transaction.atomic():
            self.perform_create(serializer)
            order = serializer.instance

            # ✅ OPTIONAL: Send SMS here
            # try:
            #     send_order_confirmation(order)
            # except Exception as e:
            #     print(f"SMS Failed: {e}")

        headers = self.get_success_headers(serializer.data)
        return Response({
            "success": True,
            "order_number": order.order_number,
            "pkId": order.pkId,
            "total": order.total
        }, status=status.HTTP_201_CREATED, headers=headers)

    @action(detail=True, methods=['post'], url_path='confirm-cod')
    def confirm_cod(self, request, order_number=None):
        """
        Confirms a Cash On Delivery order.
        Replaces 'ConfirmCODAPIView'.
        Endpoint: POST /api/orders/{order_number}/confirm_cod/
        """
        order = self.get_object()

        # 🔒 Security Check: Prevent confirmation if it's an online payment order
        if order.payment_method == "paydunya":
            return Response({
                "error": "Commande PayDunya : confirmation automatique uniquement."
            }, status=status.HTTP_403_FORBIDDEN)

        # 🔒 Security Check: Prevent double payment
        if order.payment_status == "paid":
            return Response({
                "error": "Cette commande est déjà payée."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Update details from request
        order.full_name = request.data.get("full_name", order.full_name)
        order.phone = request.data.get("phone", order.phone)
        
        # Force method to delivery and status to pending (or processed if you prefer)
        order.payment_method = "delivery"
        order.payment_status = "pending"
        order.save()

        return Response({
            "success": True,
            "message": "Commande confirmée pour paiement à la livraison."
        })
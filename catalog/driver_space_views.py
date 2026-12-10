"""Espace livreur (/livreur) : le livreur voit ses livraisons et les fait
avancer lui-même. Tout passe par delivery.set_status, donc par les mêmes règles
que pour la boutique : la livraison fait avancer la commande."""
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers, status as http, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from catalog.delivery_views import _notify, _period
from catalog.models import Delivery, DeliveryStatus, OrderStatus
from catalog.services import delivery as delivery_svc
from catalog.services import driver_accounts
from catalog.services.whatsapp import whatsapp_service

# Étapes que le livreur donne lui-même ; assigner, préparer et annuler restent
# à la boutique.
DRIVER_STEPS = {
    DeliveryStatus.PICKED_UP, DeliveryStatus.OUT_FOR_DELIVERY,
    DeliveryStatus.DELIVERED, DeliveryStatus.FAILED,
}
FINISHED = (DeliveryStatus.DELIVERED, DeliveryStatus.FAILED)


def contact_visible(d):
    """Téléphone et adresse de la cliente : livraison en cours, ou terminée
    aujourd'hui."""
    if d.status not in FINISHED:
        return True
    ended = d.delivered_at or d.failed_at or d.updated_at
    return timezone.localdate(ended) == timezone.localdate()


class DriverDeliverySerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number")
    vendor_name = serializers.CharField(source="vendor.name")
    status_display = serializers.CharField(source="get_status_display")
    customer_name = serializers.CharField(source="order.customer_name")
    customer_phone = serializers.SerializerMethodField()
    address = serializers.SerializerMethodField()
    items = serializers.SerializerMethodField()

    class Meta:
        model = Delivery
        fields = [
            "id", "order_number", "vendor_name", "status", "status_display", "quartier",
            "customer_name", "customer_phone", "address", "items", "cod_amount",
            "cod_collected", "failure_reason", "delivered_at",
        ]

    def get_customer_phone(self, d):
        return d.order.customer_phone if contact_visible(d) else None

    def get_address(self, d):
        return d.order.shipping_address if contact_visible(d) else None

    def get_items(self, d):
        return [
            {"name": i.product_name, "quantity": i.quantity}
            for i in d.order.items.all()
            if i.product.vendor_id == d.vendor_id and i.status != OrderStatus.CANCELLED
        ]


class DriverDeliveryViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = DriverDeliverySerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        user = self.request.user
        if not user.driver_profiles.exists():
            raise PermissionDenied("Ce compte n'est pas un compte livreur.")
        qs = (
            Delivery.objects.filter(driver__user=user)
            .exclude(status=DeliveryStatus.CANCELLED)
            .select_related("order", "vendor")
            .prefetch_related("order__items__product")
            .order_by("-updated_at")
        )
        if self.action == "list":
            # En cours, plus ce qui s'est terminé aujourd'hui.
            qs = qs.exclude(status=DeliveryStatus.DELIVERED, delivered_at__date__lt=timezone.localdate())
        return qs

    @action(detail=True, methods=["post"])
    def etape(self, request, pk=None):
        d = self.get_object()
        new_status = request.data.get("status")
        if new_status not in DRIVER_STEPS:
            return Response({"detail": "Cette étape revient à la boutique."}, status=http.HTTP_400_BAD_REQUEST)
        reason = (request.data.get("failure_reason") or "").strip()
        if new_status == DeliveryStatus.FAILED and not reason:
            return Response({"detail": "Indiquez le motif de l'échec."}, status=http.HTTP_400_BAD_REQUEST)
        cod = request.data.get("cod_collected")
        try:
            with transaction.atomic():
                d = delivery_svc.set_status(
                    d, new_status,
                    recipient_name=request.data.get("recipient_name", ""),
                    failure_reason=reason,
                    proof_photo=request.FILES.get("proof_photo"),
                    cod_collected=(None if cod is None else cod in (True, "true", "1", "on")),
                )
        except delivery_svc.DeliveryError as e:
            return Response({"detail": str(e)}, status=http.HTTP_400_BAD_REQUEST)
        if d.status == DeliveryStatus.DELIVERED:
            _notify(whatsapp_service.notify_delivery_completed, d)
        return Response(self.get_serializer(d).data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def driver_statement(request):
    """Relevé du livreur connecté, en lecture seule : un par boutique pour
    laquelle il livre."""
    profiles = list(request.user.driver_profiles.select_related("vendor"))
    if not profiles:
        raise PermissionDenied("Cet espace est réservé aux livreurs.")
    start, end = _period(request.query_params)
    return Response([driver_accounts.as_json(driver_accounts.statement(p, start, end)) for p in profiles])

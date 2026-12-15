"""GET/POST/DELETE /api/vendors/whatsapp-liaison/?vendor=<id> : état de la
liaison WhatsApp de l'assistant, nouveau code, ou suppression de la liaison.
Réservé au propriétaire : l'assistant enregistre des ventes et des produits."""
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .access import require_vendor_owner
from .models import Vendor, WhatsAppLinkCode
from .services import whatsapp_link


@api_view(["GET", "POST", "DELETE"])
@permission_classes([IsAuthenticated])
def whatsapp_link_view(request):
    try:
        vendor = Vendor.objects.filter(pk=request.query_params.get("vendor")).first()
    except (ValueError, DjangoValidationError):
        vendor = None
    if vendor is None:
        raise PermissionDenied("Boutique introuvable.")
    require_vendor_owner(
        request.user, vendor,
        message="Seul(e) le/la propriétaire peut relier un WhatsApp à l’assistant.",
    )

    if request.method == "DELETE":
        Vendor.objects.filter(pk=vendor.pk).update(whatsapp_lid="")
        WhatsAppLinkCode.objects.filter(vendor=vendor).delete()
        return Response(status=204)

    if request.method == "POST":
        if not whatsapp_link.reply_number(vendor):
            raise ValidationError({
                "whatsapp_number": "Renseignez d’abord le numéro WhatsApp de la boutique, puis réessayez.",
            })
        whatsapp_link.create_code(vendor)

    record = WhatsAppLinkCode.objects.filter(vendor=vendor, expires_at__gt=timezone.now()).first()
    return Response({
        "linked": bool(vendor.whatsapp_lid),
        "code": record.code if record else None,
        "expires_at": record.expires_at if record else None,
        "assistant_number": settings.WHATSAPP_ASSISTANT_NUMBER,
    })

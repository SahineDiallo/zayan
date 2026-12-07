"""API de la cloche de l'espace et des appareils abonnés aux notifications push."""
import base64
import binascii
import uuid
from urllib.parse import urlsplit

from django.conf import settings
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .access import my_vendor_ids
from .models import PushSubscription, VendorNotification, VendorStaff
from .notifications import unread_count

LIST_SIZE = 30

# Services push des navigateurs : le serveur n'envoie qu'à eux (pas d'adresse
# arbitraire fournie par un compte, qui ferait de Zayan un relais de requêtes).
PUSH_SERVICES = (
    "fcm.googleapis.com",            # Chrome, Edge, Samsung, Opera
    "push.services.mozilla.com",     # Firefox
    "push.apple.com",                # Safari (iPhone, Mac)
    "notify.windows.com",            # Edge ancien
)


def _membership(request, vendor_id):
    try:
        vendor_id = uuid.UUID(str(vendor_id))
    except ValueError:
        raise NotFound("Boutique introuvable.")
    membership = VendorStaff.objects.filter(
        vendor_id=vendor_id, user=request.user, suspended_at__isnull=True,
    ).first()
    if membership is None or vendor_id not in set(my_vendor_ids(request.user)):
        raise PermissionDenied("Vous n’avez pas accès à cette boutique.")
    return membership


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def notification_list(request):
    membership = _membership(request, request.query_params.get("vendor"))
    since = membership.notifications_seen_at or membership.created_at
    items = VendorNotification.objects.filter(vendor_id=membership.vendor_id)[:LIST_SIZE]
    return Response({
        "unread": unread_count(membership),
        "items": [
            {
                "id": n.id, "kind": n.kind, "title": n.title, "body": n.body, "url": n.url,
                "created_at": n.created_at, "unread": n.created_at > since,
            }
            for n in items
        ],
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def notification_seen(request):
    membership = _membership(request, (request.data or {}).get("vendor"))
    membership.notifications_seen_at = timezone.now()
    membership.save(update_fields=["notifications_seen_at"])
    return Response({"unread": 0})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def push_key(request):
    return Response({"public_key": settings.VAPID_PUBLIC_KEY or None})


def _key(value, size, name):
    try:
        decoded = base64.urlsafe_b64decode(str(value) + "=" * (-len(str(value)) % 4))
    except (binascii.Error, ValueError):
        decoded = b""
    if len(decoded) != size:
        raise ValidationError({name: "Clé invalide."})
    return str(value)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def push_subscribe(request):
    data = request.data or {}
    endpoint = str(data.get("endpoint") or "")
    parts = urlsplit(endpoint)
    host = (parts.hostname or "").lower()
    if parts.scheme != "https" or not any(host == s or host.endswith(f".{s}") for s in PUSH_SERVICES):
        raise ValidationError({"endpoint": "Service de notification non reconnu."})
    keys = data.get("keys") or {}
    p256dh = _key(keys.get("p256dh"), 65, "p256dh")
    auth = _key(keys.get("auth"), 16, "auth")
    # Le même appareil peut changer de compte : l'abonnement suit le dernier connecté.
    _, created = PushSubscription.objects.update_or_create(
        endpoint=endpoint, defaults={"user": request.user, "p256dh": p256dh, "auth": auth},
    )
    return Response({"subscribed": True}, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def push_unsubscribe(request):
    endpoint = str((request.data or {}).get("endpoint") or "")
    PushSubscription.objects.filter(endpoint=endpoint, user=request.user).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)

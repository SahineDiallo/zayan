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
    # Cette boutique seulement (un compte de l'équipe Zayan les verrait toutes).
    if membership is None or not my_vendor_ids(request.user).filter(id=vendor_id).exists():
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
    data = request.data or {}
    membership = _membership(request, data.get("vendor"))
    if "last" in data:
        # Vu jusqu'à la dernière notification affichée, et non jusqu'à
        # maintenant : une notification enregistrée pendant ce temps (sa
        # transaction pas encore validée) reste non lue.
        seen = _shown_at(membership, data.get("last"))
    else:
        seen = timezone.now()  # client d'avant ce champ
    if seen and (membership.notifications_seen_at is None or seen > membership.notifications_seen_at):
        membership.notifications_seen_at = seen
        membership.save(update_fields=["notifications_seen_at"])
    return Response({"unread": unread_count(membership)})


def _shown_at(membership, last):
    """Date de la notification `last` de cette boutique, None si inconnue (ou rien d'affiché)."""
    try:
        pk = int(last)
    except (TypeError, ValueError):
        return None
    return (
        VendorNotification.objects.filter(vendor_id=membership.vendor_id, pk=pk)
        .values_list("created_at", flat=True).first()
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def push_key(request):
    return Response({"public_key": settings.VAPID_PUBLIC_KEY or None})


def _key(value, size, name):
    text = str(value)
    # Longueur de la clé encodée bornée avant tout décodage.
    if len(text) > (size + 2) // 3 * 4:
        raise ValidationError({name: "Clé invalide."})
    try:
        decoded = base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))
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
    if len(endpoint) > PushSubscription._meta.get_field("endpoint").max_length:
        raise ValidationError({"endpoint": "Adresse trop longue."})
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

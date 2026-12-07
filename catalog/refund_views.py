"""Cancellations, disputes and refunds.

Buyer (order_number is the bearer token, no account needed):
  POST /api/orders/<order_number>/cancel/     {reason}
  POST /api/orders/<order_number>/claim/      {reason, detail?, contact_phone?}
  GET  /api/orders/<order_number>/claim/      -> claims + cancel eligibility

Vendor (authenticated, staff of a vendor on the order):
  POST /api/orders/<order_number>/vendor-reject/  {reason}

Staff (/gestion):
  GET  /api/admin/claims/                     ?status=open
  POST /api/admin/claims/<pk>/resolve/        {resolution, note?, reverse_settlement_ids?[]}
  POST /api/admin/settlements/<pk>/reverse/   {reason}
"""

import logging

from django.utils import timezone
from rest_framework import status as http, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticated
from rest_framework.response import Response

from vendors.access import VendorPermission, my_vendor_ids, permitted_vendor_ids
from vendors.models import Vendor

from .models import (
    Claim, ClaimReason, ClaimRole, ClaimStatus, Order, OrderStatus,
    SettlementStatus, VendorSettlement,
)
from .ops_serializers import ClaimSerializer
from .services.vendor_notifications import notify_claim_opened, notify_order_cancelled
from .services import inventory
from .services import refund as refund_svc
from .services import settlement as settlement_svc
from .services.whatsapp import whatsapp_service

logger = logging.getLogger(__name__)


def _get_order(order_number):
    return Order.objects.filter(order_number=order_number).first()


def _user_vendor_ids_on_order(user, order):
    if not user or not user.is_authenticated:
        return set()
    return set(
        Vendor.objects.filter(
            id__in=my_vendor_ids(user), products__order_items__order=order
        ).values_list("id", flat=True)
    )


# --- buyer: cancel ----------------------------------------------------------

@api_view(["POST"])
@permission_classes([AllowAny])
def cancel_order_view(request, order_number):
    order = _get_order(order_number)
    if order is None:
        return Response({"detail": "Commande introuvable."}, status=http.HTTP_404_NOT_FOUND)
    reason = (request.data or {}).get("reason", "").strip()[:255]
    try:
        order, refund = refund_svc.cancel_order(
            order.order_number, reason=reason, actor_role=ClaimRole.BUYER,
        )
    except refund_svc.CancelBlocked as e:
        return Response({"detail": str(e)}, status=http.HTTP_409_CONFLICT)
    except refund_svc.RefundError as e:
        return Response({"detail": str(e)}, status=http.HTTP_502_BAD_GATEWAY)
    notify_order_cancelled(order, reason)
    return Response({
        "order_number": order.order_number,
        "status": order.status,
        "refunded": refund is not None,
    })


# --- vendor: reject -------------------------------------------------------

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def vendor_reject_view(request, order_number):
    order = _get_order(order_number)
    if order is None:
        return Response({"detail": "Commande introuvable."}, status=http.HTTP_404_NOT_FOUND)

    allowed_vendor_ids = set(permitted_vendor_ids(request.user, VendorPermission.ORDERS))
    on_order = _user_vendor_ids_on_order(request.user, order) & allowed_vendor_ids
    if not on_order:
        return Response({"detail": "Vous n'avez pas accès à cette commande."},
                        status=http.HTTP_403_FORBIDDEN)

    reason = (request.data or {}).get("reason", "").strip()[:255] or "Refusée par le vendeur"
    order_vendor_ids = {
        v for v in order.items.values_list("product__vendor_id", flat=True) if v
    }
    single_vendor = order_vendor_ids <= on_order and len(order_vendor_ids) == 1

    if single_vendor:
        try:
            order, refund = refund_svc.cancel_order(
                order.order_number, reason=reason, actor_role=ClaimRole.VENDOR,
            )
        except refund_svc.CancelBlocked as e:
            return Response({"detail": str(e)}, status=http.HTTP_409_CONFLICT)
        except refund_svc.RefundError as e:
            return Response({"detail": str(e)}, status=http.HTTP_502_BAD_GATEWAY)
        return Response({"order_number": order.order_number, "status": order.status,
                         "refunded": refund is not None, "mode": "full"})

    # Multi-vendor: cancel only this vendor's lines, restock them, and open a
    # staff claim so a partial refund is handled by a human (Wave refunds the
    # whole session — no partial).
    items = order.items.filter(product__vendor_id__in=on_order).exclude(status=OrderStatus.CANCELLED)
    for it in items.select_related("variant", "product"):
        inventory.restock_item(it)  # no-op if this item's stock was never actually deducted
        it.status = OrderStatus.CANCELLED
        it.save(update_fields=["status", "updated_at"])
    order.sync_status_from_items()
    # Kill this vendor's delivery for the order (the others stay).
    from .models import Delivery, DeliveryStatus
    Delivery.objects.filter(order=order, vendor_id__in=on_order).exclude(
        status__in=[DeliveryStatus.DELIVERED, DeliveryStatus.FAILED]
    ).update(status=DeliveryStatus.FAILED, failure_reason=f"Vendeur a refusé ({reason})",
             failed_at=timezone.now(), updated_at=timezone.now())
    claim = Claim.objects.create(
        order=order, opened_by_role=ClaimRole.VENDOR, opened_by=request.user,
        reason=ClaimReason.VENDOR_REJECTED,
        detail=f"Vendeur a refusé ses articles. Motif: {reason}. Remboursement partiel à traiter.",
    )
    try:
        whatsapp_service.notify_claim_opened(claim)
    except Exception:  # noqa: BLE001
        logger.exception("claim notification failed")
    return Response({"order_number": order.order_number, "status": order.status,
                     "mode": "partial", "claim_opened": True})


# --- claims (buyer + vendor open; staff resolve) --------------------------

@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def order_claim_view(request, order_number):
    order = _get_order(order_number)
    if order is None:
        return Response({"detail": "Commande introuvable."}, status=http.HTTP_404_NOT_FOUND)

    if request.method == "GET":
        can, auto_refund, why = refund_svc.cancel_eligibility(order)
        return Response({
            "order_number": order.order_number,
            "status": order.status,
            "payment_status": order.payment_status,
            "can_cancel": can,
            "cancel_blocked_reason": why,
            "auto_refund": auto_refund,
            "claims": ClaimSerializer(
                order.claims.all(), many=True, context={"request": request}
            ).data,
        })

    data = request.data or {}
    reason = data.get("reason")
    if reason not in ClaimReason.values:
        return Response({"detail": "Motif invalide."}, status=http.HTTP_400_BAD_REQUEST)
    role = ClaimRole.VENDOR if _user_vendor_ids_on_order(request.user, order) else ClaimRole.BUYER
    if order.claims.filter(status=ClaimStatus.OPEN).exists():
        return Response({"detail": "Un litige est déjà ouvert pour cette commande."},
                        status=http.HTTP_409_CONFLICT)
    claim = Claim.objects.create(
        order=order,
        opened_by_role=role,
        opened_by=request.user if request.user.is_authenticated else None,
        contact_phone=(data.get("contact_phone") or order.customer_phone or "")[:20],
        reason=reason,
        detail=(data.get("detail") or "")[:2000],
    )
    if role == ClaimRole.BUYER:
        notify_claim_opened(claim)  # la boutique qui l'ouvre le sait déjà
    try:
        whatsapp_service.notify_claim_opened(claim)
    except Exception:  # noqa: BLE001
        logger.exception("claim notification failed")
    return Response(ClaimSerializer(claim, context={"request": request}).data,
                    status=http.HTTP_201_CREATED)


class ClaimViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ClaimSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        qs = Claim.objects.select_related("order").prefetch_related(
            "order__items__product__vendor", "order__refunds", "order__settlements__vendor"
        )
        status_param = self.request.query_params.get("status")
        if status_param == "open":
            qs = qs.filter(status=ClaimStatus.OPEN)
        elif status_param:
            qs = qs.filter(status=status_param)
        return qs.order_by("-created_at")

    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        claim = self.get_object()
        if claim.status != ClaimStatus.OPEN:
            return Response({"detail": "Litige déjà traité."}, status=http.HTTP_409_CONFLICT)
        resolution = request.data.get("resolution")
        note = (request.data.get("note") or "")[:2000]
        reverse_ids = request.data.get("reverse_settlement_ids") or []

        if resolution not in ("refund", "reject", "replace"):
            return Response({"detail": "resolution invalide."}, status=http.HTTP_400_BAD_REQUEST)

        # Reverse any already-paid vendor settlements the staffer selected.
        for sid in reverse_ids:
            s = VendorSettlement.objects.filter(pk=sid, order=claim.order).first()
            if s and s.status == SettlementStatus.PAID:
                try:
                    settlement_svc.reverse_settlement(s, reason=f"Litige {claim.pk}", actor=request.user)
                except settlement_svc.SettlementError as e:
                    return Response({"detail": str(e)}, status=http.HTTP_502_BAD_GATEWAY)

        if resolution == "refund":
            try:
                refund_svc.refund_order(
                    claim.order.order_number, reason=f"Litige résolu — {note}"[:255],
                    actor=request.user, allow_when_settled=True,
                )
            except refund_svc.RefundError as e:
                return Response({"detail": str(e)}, status=http.HTTP_502_BAD_GATEWAY)
            claim.status = ClaimStatus.RESOLVED_REFUND
        elif resolution == "replace":
            claim.status = ClaimStatus.RESOLVED_REPLACED
        else:
            claim.status = ClaimStatus.RESOLVED_REJECTED

        claim.resolution_note = note
        claim.resolved_by = request.user
        claim.resolved_at = timezone.now()
        claim.save(update_fields=["status", "resolution_note", "resolved_by", "resolved_at", "updated_at"])
        return Response(ClaimSerializer(claim, context={"request": request}).data)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def reverse_settlement_view(request, pk):
    s = VendorSettlement.objects.filter(pk=pk).first()
    if s is None:
        return Response({"detail": "Règlement introuvable."}, status=http.HTTP_404_NOT_FOUND)
    reason = (request.data or {}).get("reason", "").strip()[:255]
    try:
        settlement_svc.reverse_settlement(s, reason=reason, actor=request.user)
    except settlement_svc.SettlementError as e:
        return Response({"detail": str(e)}, status=http.HTTP_502_BAD_GATEWAY)
    return Response({"pkId": str(s.pk), "status": s.status})

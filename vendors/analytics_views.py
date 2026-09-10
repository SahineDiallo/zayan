"""Admin-only subscription analytics API (Stripe-style).

  GET  /api/admin/analytics/overview/
  GET  /api/admin/analytics/timeseries/?months=12
  GET  /api/admin/analytics/relances/
  GET  /api/admin/analytics/payments/?status=&plan=&limit=&offset=
  POST /api/admin/analytics/relance/<vendor_id>/     -> send a reminder WhatsApp
  POST /api/admin/analytics/sweep/<payment_id>/      -> retry a failed revenue sweep
"""

from django.conf import settings
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response

from catalog.services.whatsapp import whatsapp_service
from vendors import analytics
from vendors.models import SubscriptionPayment, Vendor
from vendors.plans import plan_config
from vendors.services import subscription


@api_view(["GET"])
@permission_classes([IsAdminUser])
def analytics_overview(request):
    return Response(analytics.overview())


@api_view(["GET"])
@permission_classes([IsAdminUser])
def analytics_timeseries(request):
    try:
        months = max(1, min(36, int(request.query_params.get("months", 12))))
    except ValueError:
        months = 12
    return Response(analytics.timeseries(months=months))


@api_view(["GET"])
@permission_classes([IsAdminUser])
def analytics_relances(request):
    return Response(analytics.relances())


@api_view(["GET"])
@permission_classes([IsAdminUser])
def analytics_payments(request):
    qs = SubscriptionPayment.objects.select_related("vendor").order_by("-created_at")
    status = request.query_params.get("status")
    plan = request.query_params.get("plan")
    if status:
        qs = qs.filter(status=status)
    if plan:
        qs = qs.filter(plan=plan)
    try:
        limit = max(1, min(200, int(request.query_params.get("limit", 50))))
        offset = max(0, int(request.query_params.get("offset", 0)))
    except ValueError:
        limit, offset = 50, 0
    total = qs.count()
    rows = [
        {
            "id": str(p.id), "vendor": p.vendor.name, "vendor_slug": p.vendor.slug,
            "plan": p.plan, "billing_period": p.billing_period, "amount": p.amount,
            "status": p.status, "is_renewal": p.is_renewal,
            "wave_transaction_id": p.wave_transaction_id,
            "payout_status": p.payout_status, "payout_wave_id": p.payout_wave_id,
            "payout_msisdn": p.payout_msisdn,
            "period_start": p.period_start, "period_end": p.period_end,
            "paid_at": p.paid_at, "created_at": p.created_at,
        }
        for p in qs[offset:offset + limit]
    ]
    return Response({"total": total, "limit": limit, "offset": offset, "results": rows})


@api_view(["POST"])
@permission_classes([IsAdminUser])
def analytics_relance(request, vendor_id):
    vendor = get_object_or_404(Vendor, id=vendor_id)
    now = timezone.now()
    dash = f"{settings.FRONTEND_URL.rstrip('/')}/vendeur/abonnement"

    if vendor.subscription_status == "PAST_DUE":
        sent = whatsapp_service.notify_subscription_lapsed(vendor, dash)
    else:
        left = 0
        if vendor.access_until:
            left = max(0, (vendor.access_until - now).days)
        sent = whatsapp_service.notify_subscription_reminder(vendor, left, dash)

    vendor.last_reminded_at = now
    vendor.save(update_fields=["last_reminded_at", "updated_at"])
    return Response({"sent": bool(sent), "last_reminded_at": now})


@api_view(["POST"])
@permission_classes([IsAdminUser])
def analytics_sweep_retry(request, payment_id):
    payment = get_object_or_404(SubscriptionPayment, id=payment_id)
    subscription.sweep_subscription_revenue(payment)
    payment.refresh_from_db()
    return Response({"payout_status": payment.payout_status, "payout_wave_id": payment.payout_wave_id,
                     "payout_error": payment.payout_error})

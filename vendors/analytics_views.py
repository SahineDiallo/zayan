"""Admin-only subscription analytics API (Stripe-style).

  GET  /api/admin/analytics/overview/
  GET  /api/admin/analytics/timeseries/?months=12
  GET  /api/admin/analytics/relances/
  GET  /api/admin/analytics/payments/?status=&plan=&limit=&offset=
  POST /api/admin/analytics/relance/<vendor_id>/     -> send a reminder WhatsApp
  POST /api/admin/analytics/sweep/<payment_id>/      -> retry a failed revenue sweep
  GET  /api/admin/analytics/orders/?status=&vendor=&payment_method=&start_date=&end_date=&limit=&offset=
       -> only orders spanning 2+ distinct vendors (Zayan's own concern —
          a single-vendor order is already visible from that vendor's own
          dashboard, nothing for Zayan staff to reconcile there).
  GET  /api/admin/analytics/vendors/?plan=&status=&limit=&offset=
  POST /api/admin/analytics/vendors/<vendor_id>/toggle-active/   -> flips Vendor.is_active
"""

from django.conf import settings
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response

from catalog.models import Order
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


@api_view(["GET"])
@permission_classes([IsAdminUser])
def analytics_orders(request):
    """Multi-vendor orders only — an order combining products from 2+
    different shops, which is Zayan's own concern to reconcile (split
    payouts, mixed delivery, etc). A single-vendor order is already fully
    visible from that vendor's own dashboard, so it's excluded here.
    Detail for a single order is already served by
    GET /api/orders/<order_number>/, which returns the full OrderSerializer
    to staff — no separate detail endpoint needed here."""
    qs = Order.objects.select_related("user").prefetch_related(
        "items__product__vendor"
    ).annotate(
        vendor_count=Count("items__product__vendor", distinct=True)
    ).filter(vendor_count__gte=2).order_by("-created_at")

    status = request.query_params.get("status")
    if status:
        qs = qs.filter(status=status)
    payment_method = request.query_params.get("payment_method")
    if payment_method:
        qs = qs.filter(payment_method=payment_method)
    vendor_id = request.query_params.get("vendor")
    if vendor_id:
        qs = qs.filter(items__product__vendor_id=vendor_id)
    start_date = request.query_params.get("start_date")
    if start_date:
        qs = qs.filter(created_at__date__gte=start_date)
    end_date = request.query_params.get("end_date")
    if end_date:
        qs = qs.filter(created_at__date__lte=end_date)
    search = request.query_params.get("search")
    if search:
        qs = qs.filter(
            Q(order_number__icontains=search)
            | Q(customer_name__icontains=search)
            | Q(customer_phone__icontains=search)
        )
    qs = qs.distinct()

    try:
        limit = max(1, min(200, int(request.query_params.get("limit", 50))))
        offset = max(0, int(request.query_params.get("offset", 0)))
    except ValueError:
        limit, offset = 50, 0
    total = qs.count()

    rows = []
    for o in qs[offset:offset + limit]:
        vendor_names = sorted({
            i.product.vendor.name for i in o.items.all() if i.product and i.product.vendor
        })
        rows.append({
            "order_number": o.order_number,
            "customer_name": o.customer_name,
            "customer_phone": o.customer_phone,
            "vendors": vendor_names,
            "channel": o.channel,
            "status": o.status,
            "status_display": o.get_status_display(),
            "payment_status": o.payment_status,
            "payment_method": o.payment_method,
            "total": o.total,
            "item_count": o.items.count(),
            "created_at": o.created_at,
        })
    return Response({"total": total, "limit": limit, "offset": offset, "results": rows})


@api_view(["GET"])
@permission_classes([IsAdminUser])
def analytics_vendors(request):
    """Every vendor, with plan/subscription status — the admin roster."""
    qs = Vendor.objects.all().order_by("-created_at")

    plan = request.query_params.get("plan")
    if plan:
        qs = qs.filter(plan=plan)
    status = request.query_params.get("status")
    if status:
        qs = qs.filter(status=status)
    search = request.query_params.get("search")
    if search:
        qs = qs.filter(name__icontains=search)

    try:
        limit = max(1, min(200, int(request.query_params.get("limit", 50))))
        offset = max(0, int(request.query_params.get("offset", 0)))
    except ValueError:
        limit, offset = 50, 0
    total = qs.count()

    rows = [
        {
            "id": str(v.id), "name": v.name, "slug": v.slug,
            "plan": v.plan, "plan_name": plan_config(v.plan)["name"],
            "status": v.status, "is_active": v.is_active,
            "subscription_status": v.subscription_status,
            "phone": v.phone, "email": v.email,
            "created_at": v.created_at,
        }
        for v in qs[offset:offset + limit]
    ]
    return Response({"total": total, "limit": limit, "offset": offset, "results": rows})


@api_view(["POST"])
@permission_classes([IsAdminUser])
def analytics_vendor_toggle_active(request, vendor_id):
    """Zayan staff oversight switch — same Vendor.is_active flag the vendor
    themself controls from Paramètres. Either side can flip it; whichever
    was set last wins, same as any other shared boolean field."""
    vendor = get_object_or_404(Vendor, id=vendor_id)
    vendor.is_active = not vendor.is_active
    vendor.save(update_fields=["is_active", "updated_at"])
    return Response({"id": str(vendor.id), "is_active": vendor.is_active})

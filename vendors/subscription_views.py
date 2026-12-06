"""Vendor subscription billing endpoints (Wave checkout).

  GET  /api/subscription/                      -> current subscription state
  POST /api/subscription/pay/   {billing_period} -> {wave_launch_url}
  GET  /api/subscription/reconcile/<payment_id>/  -> reconcile a pending payment
"""

import logging

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .access import require_vendor_owner
from .entitlements import downgrade_preview
from .models import SubscriptionPayment, Vendor
from .plans import FREE_PLAN, PLANS, SubscriptionStatus, VendorPlan, is_recurring_upgrade, plan_billing, plan_config, plan_price
from .services import subscription

logger = logging.getLogger(__name__)


def _my_vendor(user):
    # Une place suspendue ne donne plus accès à l'abonnement de la boutique.
    return Vendor.objects.filter(staff__user=user, staff__suspended_at__isnull=True).distinct().first()


def _month_commission(vendor):
    """Commission (retenue ou due) sur les ventes du mois en cours, en FCFA :
    la page Abonnement la compare au prix de Lingeer."""
    from django.db.models import Sum
    from django.utils import timezone

    start = timezone.localtime().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    total = vendor.commission_entries.filter(created_at__gte=start).aggregate(t=Sum("amount"))["t"]
    return int(total or 0)


def _upgrade_quotes(vendor):
    """Montant au prorata de chaque offre supérieure, si la montée immédiate
    est possible (offre payante en cours), sinon {}."""
    import math

    from django.utils import timezone

    now = timezone.now()
    if not subscription.can_upgrade_now(vendor, now):
        return {}
    days_left = math.ceil((vendor.paid_until - now).total_seconds() / 86400)
    return {
        code: {"amount": subscription.prorated_upgrade_amount(vendor, code, now=now), "days_left": days_left}
        for code in PLANS if is_recurring_upgrade(vendor.plan, code)
    }


def _state(vendor):
    from datetime import timedelta

    from django.conf import settings
    from django.utils import timezone

    cfg = plan_config(vendor.plan)
    last = vendor.subscription_payments.order_by("-created_at").first()
    billing = plan_billing(vendor.plan)

    commission = None
    if (vendor.commission_rate or 0) > 0:
        from catalog.services import commission as commission_svc

        owed = commission_svc.owed_total(vendor)
        last_comm = vendor.commission_payments.order_by("-created_at").first()
        commission = {
            "rate": float(vendor.commission_rate or 0),
            "owed": int(owed),
            "month_total": _month_commission(vendor),
            "last_payment": None if not last_comm else {
                "id": str(last_comm.id),
                "status": last_comm.status,
                "amount": last_comm.amount,
                "wave_launch_url": last_comm.wave_launch_url,
                "created_at": last_comm.created_at,
            },
        }

    grace_days = getattr(settings, "SUBSCRIPTION_GRACE_DAYS", 3)
    until = vendor.access_until
    now = timezone.now()
    renewal_due = bool(until and until <= now)
    grace_ends_at = (until + timedelta(days=grace_days)) if until else None
    in_grace = bool(renewal_due and grace_ends_at and grace_ends_at > now)

    # Full billing history for the Abonnement page's invoice table — every
    # charge attempt, not just the most recent (that's `last_payment` below,
    # kept for existing callers). Capped at 50: a vendor billed monthly for
    # years is still well under that, and this is a display list, not an
    # export.
    history = [
        {
            "id": str(p.id),
            "status": p.status,
            "amount": p.amount,
            "billing_period": p.billing_period,
            "paid_at": p.paid_at,
            "created_at": p.created_at,
            "is_renewal": p.is_renewal,
            "kind": p.kind,
        }
        for p in vendor.subscription_payments.order_by("-created_at")[:50]
    ]

    pending_plan_name = plan_config(vendor.pending_plan)["name"] if vendor.pending_plan else None

    return {
        "plan": vendor.plan,
        "plan_name": cfg["name"],
        "pending_plan": vendor.pending_plan,
        "pending_plan_name": pending_plan_name,
        "billing": billing,
        "billing_period": vendor.plan_billing_period,
        "subscription_status": vendor.subscription_status,
        "trial_ends_at": vendor.trial_ends_at,
        "trial_days_left": vendor.trial_days_left,
        "paid_until": vendor.paid_until,
        "access_until": until,
        "renewal_due": renewal_due,
        "in_grace": in_grace,
        "grace_ends_at": grace_ends_at,
        "price_month": cfg["price_month"],
        "price_year": cfg["price_year"],
        "commission": commission,
        "last_payment": None if not last else {
            "id": str(last.id),
            "status": last.status,
            "amount": last.amount,
            "billing_period": last.billing_period,
            "wave_launch_url": last.wave_launch_url,
            "created_at": last.created_at,
        },
        "history": history,
        "upgrade_quotes": _upgrade_quotes(vendor),
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def subscription_state(request):
    vendor = _my_vendor(request.user)
    if not vendor:
        return Response({"detail": "Aucune boutique."}, status=404)
    return Response(_state(vendor))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def subscription_pay(request):
    vendor = _my_vendor(request.user)
    if not vendor:
        return Response({"detail": "Aucune boutique."}, status=404)
    require_vendor_owner(request.user, vendor,
                         message="Seul(e) le/la propriétaire peut gérer l'abonnement.")

    charge_plan = vendor.pending_plan or vendor.plan
    if plan_billing(charge_plan) == "FREE":
        return Response(
            {"detail": "Choisissez d'abord une offre payante : Jànq-bi est gratuite."},
            status=400,
        )
    billing_period = (request.data or {}).get("billing_period", vendor.plan_billing_period)
    billing_period = "YEAR" if billing_period == "YEAR" else "MONTH"
    if plan_price(charge_plan, billing_period) is None:
        return Response(
            {"detail": f"L'offre {plan_config(charge_plan)['name']} n'a pas de tarif annuel."},
            status=400,
        )

    # Reuse a still-open checkout instead of stacking duplicates.
    open_pay = vendor.subscription_payments.filter(status="PENDING").order_by("-created_at").first()
    if open_pay and open_pay.wave_checkout_session_id:
        from catalog.services import wave
        try:
            s = wave.get_checkout_session(open_pay.wave_checkout_session_id)
            if s.get("checkout_status") == "open" and open_pay.billing_period == billing_period:
                return Response({"wave_launch_url": s["wave_launch_url"], "payment_id": str(open_pay.id)})
        except wave.WaveError:
            pass

    try:
        payment = subscription.create_subscription_checkout(vendor, billing_period)
    except subscription.SubscriptionError as e:
        return Response({"detail": str(e)}, status=502)
    return Response({"wave_launch_url": payment.wave_launch_url, "payment_id": str(payment.id)})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def subscription_reconcile(request, payment_id):
    vendor = _my_vendor(request.user)
    if not vendor:
        return Response({"detail": "Aucune boutique."}, status=404)
    payment = SubscriptionPayment.objects.filter(id=payment_id, vendor=vendor).first()
    if not payment:
        return Response({"detail": "Paiement introuvable."}, status=404)
    subscription.reconcile_subscription(payment)
    payment.refresh_from_db()
    vendor.refresh_from_db()
    return Response({
        "payment_status": payment.status,
        "subscription_status": vendor.subscription_status,
        "paid_until": vendor.paid_until,
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def subscription_request_upgrade(request):
    """Choose the plan the next payment buys (apply_subscription_result
    switches to it once paid). During the trial or on the free plan, any paid
    plan can be chosen. On a paid plan, a lower plan waits for the next paid
    renewal; a higher one goes through /upgrade/ (prorated, immediate) while
    the period runs, or waits for the renewal during the grace period."""
    vendor = _my_vendor(request.user)
    if not vendor:
        return Response({"detail": "Aucune boutique."}, status=404)
    require_vendor_owner(request.user, vendor,
                         message="Seul(e) le/la propriétaire peut changer de formule.")

    target_plan = (request.data or {}).get("plan")
    if target_plan not in VendorPlan.values:
        return Response({"detail": "Formule invalide."}, status=400)
    choosing = vendor.subscription_status == SubscriptionStatus.TRIALING or vendor.plan == FREE_PLAN
    if choosing and plan_billing(target_plan) != "RECURRING":
        return Response({"detail": "Choisissez une offre payante."}, status=400)
    if not choosing:
        if plan_billing(target_plan) != "RECURRING" or target_plan == vendor.plan:
            return Response(
                {"detail": "Choisissez une autre offre payante. Sans renouvellement, la boutique passe "
                           "d'elle-même sur Jànq-bi."},
                status=400,
            )
        if is_recurring_upgrade(vendor.plan, target_plan) and subscription.can_upgrade_now(vendor):
            return Response(
                {"detail": f"{plan_config(target_plan)['name']} peut s'appliquer tout de suite : "
                           "payez la différence au prorata."},
                status=400,
            )

    vendor.pending_plan = target_plan
    vendor.save(update_fields=["pending_plan", "updated_at"])
    return Response({
        "pending_plan": vendor.pending_plan,
        "pending_plan_name": plan_config(vendor.pending_plan)["name"],
        "effective_at": vendor.paid_until,
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def subscription_upgrade(request):
    """Montée immédiate : paie la différence au prorata jusqu'à l'échéance ;
    l'offre change dès le paiement (apply_subscription_result)."""
    vendor = _my_vendor(request.user)
    if not vendor:
        return Response({"detail": "Aucune boutique."}, status=404)
    require_vendor_owner(request.user, vendor,
                         message="Seul(e) le/la propriétaire peut changer de formule.")
    target_plan = (request.data or {}).get("plan")
    if target_plan not in VendorPlan.values:
        return Response({"detail": "Formule invalide."}, status=400)
    if not subscription.can_upgrade_now(vendor):
        return Response(
            {"detail": "La montée immédiate se fait pendant une période payée. Choisissez l'offre : "
                       "elle s'appliquera au paiement."},
            status=400,
        )
    if not is_recurring_upgrade(vendor.plan, target_plan):
        return Response(
            {"detail": f"Choisissez une offre supérieure à {plan_config(vendor.plan)['name']}."},
            status=400,
        )
    try:
        payment = subscription.create_upgrade_checkout(vendor, target_plan)
    except subscription.SubscriptionError as e:
        return Response({"detail": str(e)}, status=502)
    return Response({
        "wave_launch_url": payment.wave_launch_url, "payment_id": str(payment.id), "amount": payment.amount,
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def subscription_preview(request):
    """Ce qui dépassera avec l'offre visée, montré avant une descente."""
    vendor = _my_vendor(request.user)
    if not vendor:
        return Response({"detail": "Aucune boutique."}, status=404)
    target_plan = request.query_params.get("plan")
    if target_plan not in VendorPlan.values:
        return Response({"detail": "Formule invalide."}, status=400)
    return Response(downgrade_preview(vendor, target_plan))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def subscription_cancel_pending_upgrade(request):
    """Undo a queued upgrade before it takes effect."""
    vendor = _my_vendor(request.user)
    if not vendor:
        return Response({"detail": "Aucune boutique."}, status=404)
    require_vendor_owner(request.user, vendor,
                         message="Seul(e) le/la propriétaire peut changer de formule.")
    vendor.pending_plan = None
    vendor.save(update_fields=["pending_plan", "updated_at"])
    return Response({"pending_plan": None})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def commission_pay(request):
    """Diankh Bi vendor settles their outstanding POS commission via Wave."""
    vendor = _my_vendor(request.user)
    if not vendor:
        return Response({"detail": "Aucune boutique."}, status=404)
    require_vendor_owner(request.user, vendor,
                         message="Seul(e) le/la propriétaire peut régler la commission.")
    from catalog.services import commission as commission_svc
    try:
        payment = commission_svc.create_commission_checkout(vendor)
    except ValueError as e:
        return Response({"detail": str(e)}, status=400)
    except Exception as e:  # noqa: BLE001
        logger.exception("commission checkout failed for vendor %s", vendor.id)
        return Response({"detail": "Impossible de démarrer le paiement Wave."}, status=502)
    return Response({"wave_launch_url": payment.wave_launch_url, "payment_id": str(payment.id)})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def commission_reconcile(request, payment_id):
    vendor = _my_vendor(request.user)
    if not vendor:
        return Response({"detail": "Aucune boutique."}, status=404)
    from catalog.models import CommissionPayment
    from catalog.services import commission as commission_svc
    from catalog.services import wave

    payment = CommissionPayment.objects.filter(id=payment_id, vendor=vendor).first()
    if not payment:
        return Response({"detail": "Paiement introuvable."}, status=404)
    if payment.wave_checkout_session_id and payment.status == "PENDING":
        try:
            session = wave.get_checkout_session(payment.wave_checkout_session_id)
            commission_svc.apply_commission_payment(payment, session)
        except wave.WaveError as e:
            logger.warning("commission reconcile %s: %s", payment.id, e)
    payment.refresh_from_db()
    return Response({
        "payment_status": payment.status,
        "owed": int(commission_svc.owed_total(vendor)),
    })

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
from .models import SubscriptionPayment, Vendor
from .plans import PLANS, VendorPlan, is_recurring_upgrade, plan_billing, plan_config, plan_price
from .services import subscription

logger = logging.getLogger(__name__)


def _my_vendor(user):
    return Vendor.objects.filter(staff__user=user).distinct().first()


def _state(vendor):
    from datetime import timedelta

    from django.conf import settings
    from django.utils import timezone

    cfg = plan_config(vendor.plan)
    last = vendor.subscription_payments.order_by("-created_at").first()
    billing = plan_billing(vendor.plan)

    commission = None
    if billing == "ONCE" or (vendor.commission_rate or 0) > 0:
        from catalog.services import commission as commission_svc

        owed = commission_svc.owed_total(vendor)
        last_comm = vendor.commission_payments.order_by("-created_at").first()
        commission = {
            "rate": float(vendor.commission_rate or 0),
            "owed": int(owed),
            "inscription_paid": bool(vendor.inscription_paid_at),
            "inscription_paid_at": vendor.inscription_paid_at,
            "inscription_price": cfg.get("price_once"),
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
        "price_once": cfg.get("price_once"),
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

    if plan_billing(vendor.plan) == "ONCE":
        # Diankh Bi — the one-time 9 900 F inscription.
        if vendor.inscription_paid_at:
            return Response({"detail": "Inscription déjà réglée."}, status=400)
        open_pay = vendor.subscription_payments.filter(status="PENDING").order_by("-created_at").first()
        if open_pay and open_pay.wave_checkout_session_id:
            from catalog.services import wave
            try:
                s = wave.get_checkout_session(open_pay.wave_checkout_session_id)
                if s.get("checkout_status") == "open":
                    return Response({"wave_launch_url": s["wave_launch_url"], "payment_id": str(open_pay.id)})
            except wave.WaveError:
                pass
        try:
            payment = subscription.create_subscription_checkout(vendor, "ONCE")
        except subscription.SubscriptionError as e:
            return Response({"detail": str(e)}, status=502)
        return Response({"wave_launch_url": payment.wave_launch_url, "payment_id": str(payment.id)})

    billing_period = (request.data or {}).get("billing_period", vendor.plan_billing_period)
    billing_period = "YEAR" if billing_period == "YEAR" else "MONTH"
    if plan_price(vendor.plan, billing_period) is None:
        return Response(
            {"detail": f"L'offre {plan_config(vendor.plan)['name']} n'a pas de tarif annuel."},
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
    """Queue an upgrade to a higher recurring tier — takes effect at the next
    successful renewal (apply_subscription_result), never immediately: no
    proration is computed, so applying it mid-cycle would either shortchange
    the vendor for days already paid at the old rate or overcharge them
    early. Downgrades and any move to/from Diankh Bi aren't offered here."""
    vendor = _my_vendor(request.user)
    if not vendor:
        return Response({"detail": "Aucune boutique."}, status=404)
    require_vendor_owner(request.user, vendor,
                         message="Seul(e) le/la propriétaire peut changer de formule.")

    target_plan = (request.data or {}).get("plan")
    if target_plan not in VendorPlan.values:
        return Response({"detail": "Formule invalide."}, status=400)
    if not is_recurring_upgrade(vendor.plan, target_plan):
        return Response(
            {"detail": "Seul un passage vers une formule supérieure est disponible ici. "
                       "Contactez le support pour toute autre demande."},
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

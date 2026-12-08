"""Vendor subscription billing — collected through the same Wave checkout as
orders, distinguished by a `sub-<id>` client_reference. On success the
vendor's paid_until is extended by one billing period.

Wave for everything: no PayDunya. The webhook (catalog/wave_views.py) routes
`sub-*` references here.
"""

import calendar
import logging
import math
from datetime import timedelta
from fractions import Fraction

from django.db.models import Q
from django.utils import timezone

from catalog.services import wave
from catalog.services.whatsapp import whatsapp_service
from vendors.models import SubscriptionPayment, SubscriptionPaymentKind, SubscriptionPaymentStatus
from vendors.plans import (
    FREE_PLAN, SubscriptionStatus, is_recurring_upgrade, plan_billing, plan_commission_rate, plan_config,
    plan_price,
)

logger = logging.getLogger(__name__)

REF_PREFIX = "sub-"


class SubscriptionError(Exception):
    pass


def add_period(dt, period):
    """dt + 1 month or + 1 year, clamping the day for short months."""
    if period == "YEAR":
        try:
            return dt.replace(year=dt.year + 1)
        except ValueError:  # 29 Feb
            return dt.replace(year=dt.year + 1, day=28)
    m = dt.month + 1
    y = dt.year + (m - 1) // 12
    m = (m - 1) % 12 + 1
    day = min(dt.day, calendar.monthrange(y, m)[1])
    return dt.replace(year=y, month=m, day=day)


def _frontend_return_urls():
    from django.conf import settings
    base = settings.FRONTEND_URL.rstrip("/")
    return (
        f"{base}/vendeur/abonnement?pd=ok",
        f"{base}/vendeur/abonnement?pd=err",
    )


def create_subscription_checkout(vendor, billing_period, *, is_renewal=False):
    """Build a PENDING SubscriptionPayment + a Wave checkout session for it.

    If the vendor has a pending_plan (a queued upgrade — see
    subscription_request_upgrade), the next payment they make — whichever
    endpoint triggers it, there's no separate "renewal-only" flow in this
    codebase — is charged at the NEW plan's price and tagged with that plan:
    apply_subscription_result reads payment.plan back off this row to know
    which plan to actually switch the vendor to once it's paid."""
    charge_plan = vendor.pending_plan or vendor.plan
    if billing_period == "YEAR":
        billing_period = "YEAR"
    else:
        billing_period = "MONTH"
    amount = plan_price(charge_plan, billing_period)
    if not amount:
        raise SubscriptionError(
            f"L'offre {plan_config(charge_plan)['name']} n'a pas de tarif {billing_period.lower()}."
        )

    payment = SubscriptionPayment.objects.create(
        vendor=vendor, plan=charge_plan, billing_period=billing_period,
        amount=int(amount), is_renewal=is_renewal,
    )
    return _start_wave_checkout(payment)


def _start_wave_checkout(payment):
    """Ouvre la session Wave d'un paiement d'abonnement déjà créé."""
    vendor = payment.vendor
    amount = payment.amount
    success_url, error_url = _frontend_return_urls()
    try:
        session = wave.create_checkout_session(
            amount=int(amount),
            client_reference=f"{REF_PREFIX}{payment.id}",
            success_url=success_url,
            error_url=error_url,
            restrict_payer_mobile=_e164(vendor.whatsapp_number or vendor.phone),
        )
    except wave.WaveError as e:
        payment.status = SubscriptionPaymentStatus.FAILED
        payment.save(update_fields=["status", "updated_at"])
        raise SubscriptionError("Impossible de démarrer le paiement Wave. Réessayez.") from e

    payment.wave_checkout_session_id = session["id"]
    payment.wave_launch_url = session.get("wave_launch_url", "")
    when_expires = session.get("when_expires")
    if when_expires:
        payment.wave_checkout_expires_at = timezone.datetime.fromisoformat(
            when_expires.replace("Z", "+00:00")
        )
    payment.save(update_fields=[
        "wave_checkout_session_id", "wave_launch_url", "wave_checkout_expires_at", "updated_at",
    ])
    return payment


def can_upgrade_now(vendor, now=None):
    """Montée immédiate possible : offre payante en cours, échéance future."""
    now = now or timezone.now()
    return bool(
        vendor.subscription_status == SubscriptionStatus.ACTIVE
        and plan_billing(vendor.plan) == "RECURRING"
        and vendor.paid_until and vendor.paid_until > now
    )


def prorated_upgrade_amount(vendor, target_plan, now=None):
    """(prix visé − prix actuel) × temps restant ÷ durée de la période payée,
    arrondi à la centaine de FCFA supérieure, 100 FCFA au minimum. La durée
    est celle du dernier paiement de période réussi (une montée précédente
    ne la change pas)."""
    now = now or timezone.now()
    period = "YEAR" if vendor.plan_billing_period == "YEAR" else "MONTH"
    difference = int(plan_price(target_plan, period)) - int(plan_price(vendor.plan, period))
    last = (vendor.subscription_payments
            .filter(kind=SubscriptionPaymentKind.PERIOD, status=SubscriptionPaymentStatus.COMPLETED,
                    period_start__isnull=False, period_end__isnull=False)
            .order_by("-period_end").first())
    if last:
        duration = last.period_end - last.period_start
    else:
        # Échéance posée à la main (sans paiement) : une période ordinaire.
        duration = add_period(vendor.paid_until, period) - vendor.paid_until
    # Pas de plafond à une période : après un renouvellement anticipé, tout
    # le temps payé restant passe à l'offre visée et se paie.
    remaining = max(vendor.paid_until - now, timedelta(0))
    micro = timedelta(microseconds=1)
    amount = Fraction(difference) * Fraction(remaining // micro, duration // micro)
    return max(100, math.ceil(amount / 100) * 100)


def create_upgrade_checkout(vendor, target_plan):
    """Paiement UPGRADE : la différence au prorata jusqu'à paid_until."""
    now = timezone.now()
    payment = SubscriptionPayment.objects.create(
        vendor=vendor, plan=target_plan, kind=SubscriptionPaymentKind.UPGRADE,
        billing_period="YEAR" if vendor.plan_billing_period == "YEAR" else "MONTH",
        amount=prorated_upgrade_amount(vendor, target_plan, now=now),
        period_start=now, period_end=vendor.paid_until,
    )
    return _start_wave_checkout(payment)


def _apply_upgrade(payment, session, *, source):
    """Montée payée : l'offre change tout de suite, l'échéance reste."""
    from vendors.services.plan_limits import apply_plan_limits

    vendor = payment.vendor
    payment.status = SubscriptionPaymentStatus.COMPLETED
    payment.wave_transaction_id = session.get("transaction_id", "") or payment.wave_transaction_id
    payment.paid_at = timezone.now()
    payment.save(update_fields=["status", "wave_transaction_id", "paid_at", "updated_at"])
    previous_plan = vendor.plan
    # Deux montées payées dans le désordre ne doivent pas faire redescendre.
    if is_recurring_upgrade(previous_plan, payment.plan):
        vendor.plan = payment.plan
        vendor.pending_plan = None
        vendor.commission_rate = plan_commission_rate(vendor.plan)
        vendor.save(update_fields=["plan", "pending_plan", "commission_rate", "updated_at"])
        apply_plan_limits(vendor, previous_plan=previous_plan)
    else:
        logger.warning("Upgrade payment %s for %s ignored: %s is not above %s",
                       payment.id, vendor.name, payment.plan, previous_plan)
    logger.info("Upgrade %s COMPLETED via %s — %s now on %s", payment.id, source, vendor.name, vendor.plan)
    try:
        whatsapp_service.notify_subscription_active(payment)
    except Exception:  # noqa: BLE001
        logger.exception("subscription-active WhatsApp failed for %s", payment.id)
    try:
        sweep_subscription_revenue(payment)
    except Exception:  # noqa: BLE001
        logger.exception("subscription revenue sweep failed for %s", payment.id)
    return payment


def move_to_free_plan(vendor):
    """End of trial, or a paid plan not renewed after the grace period: the
    shop moves to the free plan (Jànq-bi) instead of being hidden. It stays
    online and keeps its data; Zayan takes the free plan's commission on its
    online sales. Returns apply_plan_limits' result (employees suspended)."""
    from vendors.services.plan_limits import apply_plan_limits

    vendor.plan = FREE_PLAN
    vendor.pending_plan = None
    vendor.subscription_status = SubscriptionStatus.ACTIVE
    vendor.commission_rate = plan_commission_rate(FREE_PLAN)
    vendor.trial_ends_at = None
    vendor.paid_until = None
    vendor.save(update_fields=[
        "plan", "pending_plan", "subscription_status", "commission_rate", "trial_ends_at", "paid_until", "updated_at",
    ])
    return apply_plan_limits(vendor)


def _e164(number):
    return wave.to_e164_sn(number) if number else None


def apply_subscription_result(payment, session, *, source):
    """Idempotently settle a SubscriptionPayment from a Wave checkout payload
    (webhook or reconcile). Extends the vendor's paid_until on success."""
    if payment.status == SubscriptionPaymentStatus.COMPLETED:
        return payment

    ps = session.get("payment_status")
    if ps == "succeeded" and payment.kind == SubscriptionPaymentKind.UPGRADE:
        return _apply_upgrade(payment, session, source=source)
    if ps == "succeeded":
        now = timezone.now()
        vendor = payment.vendor

        payment.status = SubscriptionPaymentStatus.COMPLETED
        payment.wave_transaction_id = session.get("transaction_id", "") or payment.wave_transaction_id
        payment.paid_at = now

        # The paid period starts after whatever the shop already has: time
        # left on a paid period, or the rest of its trial (paying on day 1
        # of the trial loses no trial day).
        starts = [now, vendor.paid_until]
        if vendor.subscription_status == SubscriptionStatus.TRIALING:
            starts.append(vendor.trial_ends_at)
        start = max(d for d in starts if d)
        end = add_period(start, payment.billing_period)
        payment.period_start = start
        payment.period_end = end
        payment.save(update_fields=[
            "status", "wave_transaction_id", "period_start", "period_end", "paid_at", "updated_at",
        ])
        vendor.paid_until = end
        vendor.subscription_status = SubscriptionStatus.ACTIVE
        vendor.plan_billing_period = payment.billing_period
        update_fields = ["paid_until", "subscription_status", "plan_billing_period", "updated_at"]
        # This payment was charged at the pending_plan's price (see
        # create_subscription_checkout) — now that it's actually paid,
        # apply the switch and clear the pending flag.
        previous_plan = vendor.plan
        if vendor.pending_plan and payment.plan == vendor.pending_plan:
            logger.info("Vendor %s upgraded %s -> %s on payment %s",
                        vendor.name, vendor.plan, payment.plan, payment.id)
            vendor.plan = payment.plan
            vendor.pending_plan = None
            update_fields += ["plan", "pending_plan"]
        # A paid plan has no commission (leaving the free plan drops its 5 %).
        vendor.commission_rate = plan_commission_rate(vendor.plan)
        update_fields.append("commission_rate")
        vendor.save(update_fields=update_fields)
        from vendors.services.plan_limits import apply_plan_limits
        apply_plan_limits(vendor, previous_plan=previous_plan if previous_plan != vendor.plan else None)
        logger.info("Subscription %s COMPLETED via %s — %s paid until %s",
                    payment.id, source, vendor.name, end.date())
        try:
            whatsapp_service.notify_subscription_active(payment)
        except Exception:  # noqa: BLE001
            logger.exception("subscription-active WhatsApp failed for %s", payment.id)
        try:
            sweep_subscription_revenue(payment)
        except Exception:  # noqa: BLE001
            logger.exception("subscription revenue sweep failed for %s", payment.id)
        return payment

    if ps in ("cancelled", "failed"):
        payment.status = (
            SubscriptionPaymentStatus.CANCELLED if ps == "cancelled"
            else SubscriptionPaymentStatus.FAILED
        )
        payment.save(update_fields=["status", "updated_at"])
    elif session.get("checkout_status") == "expired":
        # Session Wave expirée sans paiement (le vendeur a quitté la page
        # Wave) : elle ne peut plus être payée, on la clôt.
        payment.status = SubscriptionPaymentStatus.CANCELLED
        payment.save(update_fields=["status", "updated_at"])
    return payment


def sweep_subscription_revenue(payment):
    """Move a completed subscription payment out of the shared Wave wallet to
    Zayan's number (settings.ZAYAN_SUBSCRIPTION_PAYOUT_MSISDN). Idempotent via
    the payment's stored payout_idempotency_key.

    This IS a Wave payout (Zayan's own wallet -> Zayan's own number), not a
    checkout — same fee mechanics as a vendor settlement payout: Wave debits
    the wallet for receive_amount PLUS its own transfer fee on top. Sending
    the full subscription price as receive_amount would silently drain
    Zayan's wallet by more than the price every single sweep. Instead,
    receive_amount is reduced by WAVE_PAYOUT_FEE_RATE (same setting as the
    vendor settlement fix) so the wallet is debited ~exactly the subscription
    price — Zayan's own number lands slightly under the sticker price (the
    fee), rather than the wallet silently losing extra on every subscription
    payment."""
    from django.conf import settings

    if payment.status != SubscriptionPaymentStatus.COMPLETED:
        return payment
    if payment.payout_status == SubscriptionPaymentStatus.COMPLETED:
        return payment

    mobile = wave.to_e164_sn(settings.ZAYAN_SUBSCRIPTION_PAYOUT_MSISDN)
    if not mobile:
        payment.payout_status = SubscriptionPaymentStatus.FAILED
        payment.payout_error = "ZAYAN_SUBSCRIPTION_PAYOUT_MSISDN invalide"
        payment.save(update_fields=["payout_status", "payout_error", "updated_at"])
        return payment

    payment.payout_status = "PENDING"
    payment.payout_msisdn = settings.ZAYAN_SUBSCRIPTION_PAYOUT_MSISDN
    payment.save(update_fields=["payout_status", "payout_msisdn", "updated_at"])

    receive_amount = int(payment.amount) - round(int(payment.amount) * settings.WAVE_PAYOUT_FEE_RATE)
    try:
        result = wave.create_payout(
            receive_amount=receive_amount,
            mobile=mobile,
            name="Zayan abonnements",
            client_reference=f"subpay-{payment.id}",
            idempotency_key=str(payment.payout_idempotency_key),
            payment_reason=f"Abonnement {payment.plan}",
        )
    except wave.WaveError as e:
        transient = e.code in (
            "too-many-requests", "service-unavailable", "internal-server-error", "insufficient-funds",
        ) or (e.http_status or 0) >= 500
        payment.payout_status = "PENDING" if transient else SubscriptionPaymentStatus.FAILED
        payment.payout_error = f"{e.code}: {e.message}"[:200]
        payment.save(update_fields=["payout_status", "payout_error", "updated_at"])
        logger.warning("Subscription sweep %s failed (%s): %s", payment.id,
                       "transient" if transient else "final", e)
        return payment

    perr = result.get("payout_error")
    if perr:
        payment.payout_status = SubscriptionPaymentStatus.FAILED
        payment.payout_error = f"{perr.get('error_code')}: {perr.get('error_message')}"[:200]
        payment.payout_wave_id = result.get("id", "") or payment.payout_wave_id
        payment.save(update_fields=["payout_status", "payout_error", "payout_wave_id", "updated_at"])
        return payment

    payment.payout_wave_id = result.get("id", "") or payment.payout_wave_id
    st = result.get("status")
    if st == "succeeded":
        from django.utils import timezone
        payment.payout_status = SubscriptionPaymentStatus.COMPLETED
        payment.payout_at = timezone.now()
        payment.payout_error = ""
    elif st == "processing":
        payment.payout_status = "PENDING"
    else:
        payment.payout_status = SubscriptionPaymentStatus.FAILED
        payment.payout_error = "payout failed"
    payment.save(update_fields=["payout_status", "payout_at", "payout_wave_id", "payout_error", "updated_at"])
    logger.info("Subscription %s revenue swept -> %s (%s)", payment.id, payment.payout_msisdn, payment.payout_status)
    return payment


def reconcile_subscription(payment):
    if payment.status == SubscriptionPaymentStatus.COMPLETED or not payment.wave_checkout_session_id:
        return payment
    try:
        session = wave.get_checkout_session(payment.wave_checkout_session_id)
    except wave.WaveError as e:
        logger.warning("subscription reconcile %s: %s", payment.id, e)
        return payment
    return apply_subscription_result(payment, session, source="reconcile")


# Délai au-delà duquel un paiement sans date d'expiration Wave connue est
# considéré comme abandonné (une session Wave ne vit que 30 min).
STALE_PENDING_AFTER = timedelta(hours=2)


def expire_stale_subscription_payments(now=None):
    """Clôt les paiements d'abonnement restés PENDING alors que leur session
    Wave a expiré. Chaque paiement est d'abord vérifié auprès de Wave, pour
    ne jamais annuler un paiement réussi dont le webhook se serait perdu.
    Renvoie le nombre de paiements clôturés."""
    now = now or timezone.now()
    stale = SubscriptionPayment.objects.filter(status=SubscriptionPaymentStatus.PENDING).filter(
        Q(wave_checkout_expires_at__lt=now)
        | Q(wave_checkout_expires_at__isnull=True, created_at__lt=now - STALE_PENDING_AFTER)
    )
    closed = 0
    for payment in stale:
        if payment.wave_checkout_session_id:
            # Wave tranche : payé → COMPLETED, expiré/annulé → CANCELLED.
            # S'il reste PENDING (Wave injoignable), on retentera au
            # prochain passage.
            payment = reconcile_subscription(payment)
            if payment.status in (SubscriptionPaymentStatus.CANCELLED, SubscriptionPaymentStatus.FAILED):
                closed += 1
            continue
        # Aucune session Wave n'a jamais été créée : rien ne peut être payé.
        payment.status = SubscriptionPaymentStatus.CANCELLED
        payment.save(update_fields=["status", "updated_at"])
        closed += 1
    return closed


def handle_subscription_ref(client_reference, session):
    """Entry point from the Wave webhook for a `sub-<id>` reference."""
    if not client_reference or not client_reference.startswith(REF_PREFIX):
        return
    pid = client_reference[len(REF_PREFIX):]
    payment = SubscriptionPayment.objects.filter(id=pid).first()
    if not payment:
        logger.warning("Wave sub webhook: no SubscriptionPayment %s", pid)
        return
    apply_subscription_result(payment, session, source="webhook")

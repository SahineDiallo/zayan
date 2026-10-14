"""Zayan's per-sale commission (Diankh Bi plan — 6%).

Two paths:
  * ESCROW  — online / cash-on-delivery orders: Zayan holds the money, so the %
              is withheld from the vendor's payout (see settlement._commission).
              We record a COLLECTED ledger row for reporting.
  * POS     — in-shop sales: the vendor keeps the cash, so the % is recorded as
              OWED and billed to the vendor (they pay it via Wave from
              /vendeur/abonnement).
"""

import logging
from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone

from catalog.models import (
    CommissionEntry, CommissionSource, CommissionStatus, OrderStatus,
)

logger = logging.getLogger(__name__)


def _rate(vendor):
    return Decimal(str(vendor.commission_rate or 0))


def _amount(basis, rate):
    return (Decimal(str(basis)) * Decimal(str(rate)) / Decimal("100")).quantize(Decimal("1"))


def record_escrow_commission(settlement, gross, vendor):
    rate = _rate(vendor)
    if rate <= 0:
        return None
    entry, _ = CommissionEntry.objects.get_or_create(
        order=settlement.order, vendor=vendor,
        defaults={
            "settlement": settlement,
            "basis_amount": gross,
            "rate": rate,
            "amount": settlement.fee_amount or _amount(gross, rate),
            "source": CommissionSource.ESCROW,
            "status": CommissionStatus.COLLECTED,
            "collected_at": timezone.now(),
        },
    )
    return entry


def record_pos_commission(order):
    """Called after a POS sale is created. One entry for the sale's vendor."""
    vid = next((v for v in order.items.values_list("product__vendor_id", flat=True) if v), None)
    if not vid:
        return None
    from vendors.models import Vendor
    vendor = Vendor.objects.filter(id=vid).first()
    if not vendor or _rate(vendor) <= 0:
        return None
    basis = sum(
        (Decimal(str(i.line_total)) for i in order.items.filter(product__vendor_id=vid)
         .exclude(status=OrderStatus.CANCELLED)),
        Decimal("0"),
    )
    if basis <= 0:
        return None
    rate = _rate(vendor)
    entry, _ = CommissionEntry.objects.get_or_create(
        order=order, vendor=vendor,
        defaults={
            "basis_amount": basis,
            "rate": rate,
            "amount": _amount(basis, rate),
            "source": CommissionSource.POS,
            "status": CommissionStatus.OWED,
        },
    )
    return entry


def owed_entries(vendor):
    return CommissionEntry.objects.filter(vendor=vendor, status=CommissionStatus.OWED).order_by("created_at")


def owed_total(vendor):
    return owed_entries(vendor).aggregate(s=Sum("amount"))["s"] or Decimal("0")


def mark_collected(vendor, *, entry_ids=None, ref=""):
    """Flip OWED entries to COLLECTED after the vendor pays their commission."""
    qs = owed_entries(vendor)
    if entry_ids:
        qs = qs.filter(id__in=entry_ids)
    n = qs.update(
        status=CommissionStatus.COLLECTED, collected_at=timezone.now(), collected_ref=ref[:64],
        updated_at=timezone.now(),
    )
    logger.info("Commission: %s entries marked COLLECTED for vendor %s (ref=%s)", n, vendor.id, ref)
    return n


# --- vendor pays their outstanding commission via Wave -----------------------

REF_PREFIX = "comm-"


def create_commission_checkout(vendor):
    from catalog.models import CommissionPayment, CommissionPaymentStatus
    from catalog.services import wave

    entries = list(owed_entries(vendor))
    total = sum((e.amount for e in entries), Decimal("0"))
    if total <= 0:
        raise ValueError("Aucune commission à régler.")

    open_pay = vendor.commission_payments.filter(status=CommissionPaymentStatus.PENDING).order_by("-created_at").first()
    if open_pay and open_pay.wave_checkout_session_id:
        try:
            s = wave.get_checkout_session(open_pay.wave_checkout_session_id)
            if s.get("checkout_status") == "open":
                return open_pay
        except wave.WaveError:
            pass

    payment = CommissionPayment.objects.create(
        vendor=vendor, amount=int(total), entry_ids=[str(e.id) for e in entries],
    )
    from django.conf import settings
    base = settings.FRONTEND_URL.rstrip("/")
    session = wave.create_checkout_session(
        amount=int(total),
        client_reference=f"{REF_PREFIX}{payment.id}",
        success_url=f"{base}/vendeur/abonnement?comm=ok",
        error_url=f"{base}/vendeur/abonnement?comm=err",
        restrict_payer_mobile=wave.to_e164_sn(vendor.whatsapp_number or vendor.phone),
    )
    payment.wave_checkout_session_id = session["id"]
    payment.wave_launch_url = session.get("wave_launch_url", "")
    when = session.get("when_expires")
    if when:
        payment.wave_checkout_expires_at = timezone.datetime.fromisoformat(when.replace("Z", "+00:00"))
    payment.save(update_fields=["wave_checkout_session_id", "wave_launch_url", "wave_checkout_expires_at", "updated_at"])
    return payment


def apply_commission_payment(payment, session):
    from catalog.models import CommissionPaymentStatus

    if payment.status == CommissionPaymentStatus.COMPLETED:
        return payment
    ps = session.get("payment_status")
    if ps == "succeeded":
        payment.status = CommissionPaymentStatus.COMPLETED
        payment.wave_transaction_id = session.get("transaction_id", "") or payment.wave_transaction_id
        payment.paid_at = timezone.now()
        payment.save(update_fields=["status", "wave_transaction_id", "paid_at", "updated_at"])
        mark_collected(payment.vendor, entry_ids=payment.entry_ids, ref=payment.wave_transaction_id or str(payment.id))
        try:
            _sweep(payment)
        except Exception:  # noqa: BLE001
            logger.exception("commission revenue sweep failed for %s", payment.id)
    elif ps in ("cancelled", "failed"):
        payment.status = CommissionPaymentStatus.FAILED
        payment.save(update_fields=["status", "updated_at"])
    return payment


def _sweep(payment):
    """Move a completed commission payment out of the shared wallet to Zayan.

    Same payout fee mechanics as vendors.services.subscription.
    sweep_subscription_revenue: this is a wallet-to-Zayan's-own-number
    payout, so receive_amount is reduced by WAVE_PAYOUT_FEE_RATE to keep
    Wave's own transfer fee from draining the wallet beyond the commission
    amount itself."""
    from django.conf import settings

    from catalog.models import CommissionPaymentStatus
    from catalog.services import wave

    if payment.payout_status == CommissionPaymentStatus.COMPLETED:
        return
    mobile = wave.to_e164_sn(settings.ZAYAN_SUBSCRIPTION_PAYOUT_MSISDN)
    if not mobile:
        payment.payout_status = CommissionPaymentStatus.FAILED
        payment.payout_error = "ZAYAN_SUBSCRIPTION_PAYOUT_MSISDN invalide"
        payment.save(update_fields=["payout_status", "payout_error", "updated_at"])
        return
    receive_amount = int(payment.amount) - round(int(payment.amount) * settings.WAVE_PAYOUT_FEE_RATE)
    try:
        result = wave.create_payout(
            receive_amount=receive_amount, mobile=mobile, name="Zayan commission",
            client_reference=f"comm-sweep-{payment.id}",
            idempotency_key=str(payment.payout_idempotency_key),
            payment_reason=f"Commission {payment.vendor_id}",
        )
    except wave.WaveError as e:
        payment.payout_status = CommissionPaymentStatus.FAILED
        payment.payout_error = f"{e.code}: {e.message}"
        payment.save(update_fields=["payout_status", "payout_error", "updated_at"])
        return
    payment.payout_wave_id = result.get("id", "")
    payment.payout_status = (
        CommissionPaymentStatus.COMPLETED if result.get("status") == "succeeded"
        else CommissionPaymentStatus.PENDING
    )
    payment.save(update_fields=["payout_wave_id", "payout_status", "updated_at"])


def handle_commission_ref(client_reference, session):
    """Webhook route for a `comm-<id>` checkout reference."""
    from catalog.models import CommissionPayment

    pid = client_reference[len(REF_PREFIX):]
    payment = CommissionPayment.objects.filter(id=pid).first()
    if not payment:
        logger.warning("commission webhook: no CommissionPayment %s", pid)
        return
    apply_commission_payment(payment, session)

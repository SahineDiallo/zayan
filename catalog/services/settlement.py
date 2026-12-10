"""Vendor settlement — pay each vendor their share of an order via a Wave
payout to their Wave number.

For an ONLINE Wave order, this now fires as soon as payment clears
(settle_on_payment, called from catalog.wave_views._apply_checkout_result) —
not gated on delivery. settle_vendor_on_delivery/auto_settle_order remain as
a safety net for anything that slips past that (the payment-time call failed,
or an order was paid before this change shipped) and as the CASH path, which
never gets paid via Wave at all.

The vendor is paid the products only, minus a commission (0 for now). The
delivery fee never goes through Zayan: online payment covers the products,
and the customer pays the delivery in cash to the courier (see wave_views). One VendorSettlement row per (order, vendor); its stored
idempotency_key is reused on every payout retry.
"""

import logging
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from catalog.models import (
    Order, OrderStatus, PaymentMethod, PaymentStatus, SettlementStatus, VendorSettlement,
)
from catalog.services import wave
from catalog.services.whatsapp import whatsapp_service
from vendors.models import Vendor

logger = logging.getLogger(__name__)


class SettlementError(Exception):
    pass


def build_settlements(order, *, require_delivered=True):
    """Create the PENDING VendorSettlement rows for a paid order (idempotent —
    won't duplicate an existing row).

    `require_delivered=True` (the default) is for the delivery-triggered
    safety-net paths (settle_vendor_on_delivery, auto_settle_order) — the
    normal online-Wave path (settle_on_payment) calls this with
    require_delivered=False since payout no longer waits on delivery status.
    """
    if order.payment_status != PaymentStatus.PAID:
        raise SettlementError(f"Order {order.order_number} is not paid ({order.payment_status}).")
    if require_delivered and str(order.status).upper() != OrderStatus.DELIVERED:
        raise SettlementError(
            f"Order {order.order_number} is not delivered yet (status={order.status}). "
            f"Use --force to settle anyway."
        )

    gross_by_vendor = {}
    for item in order.items.select_related("product"):
        vid = item.product.vendor_id
        if not vid:
            continue
        gross_by_vendor[vid] = gross_by_vendor.get(vid, Decimal("0")) + Decimal(str(item.line_total))

    rows = []
    for vendor in Vendor.objects.filter(id__in=gross_by_vendor):
        gross = gross_by_vendor[vendor.id]
        fee = _commission(gross, vendor)
        row, created = VendorSettlement.objects.get_or_create(
            order=order, vendor=vendor,
            defaults={"gross_amount": gross, "fee_amount": fee, "net_amount": gross - fee},
        )
        if created and fee > 0:
            _record_commission(row, gross, vendor)
        rows.append(row)
    return rows


def _commission(gross, vendor):
    rate = Decimal(str(vendor.commission_rate or 0))
    if rate <= 0:
        return Decimal("0")
    return (Decimal(str(gross)) * rate / Decimal("100")).quantize(Decimal("1"))


def _record_commission(settlement, gross, vendor):
    """Ledger row for the % withheld from a Wave-settled order (informational —
    the money never leaves Zayan's wallet)."""
    try:
        from catalog.services import commission
        commission.record_escrow_commission(settlement, gross, vendor)
    except Exception:  # noqa: BLE001
        logger.exception("commission ledger write failed for settlement %s", settlement.pk)


def execute_settlement(settlement):
    """Fire (or re-fire) the Wave payout for one settlement row. Safe to call
    repeatedly — the idempotency key guarantees a single transfer."""
    s = settlement
    # Déjà payé, ou repris manuellement (reverse_settlement) : jamais de
    # nouveau virement depuis ici.
    if s.status in (SettlementStatus.PAID, SettlementStatus.REVERSED):
        return s

    vendor = s.vendor
    mobile = wave.to_e164_sn(vendor.wave_number)
    if not mobile:
        s.status = SettlementStatus.FAILED
        s.error_code = "no-wave-number"
        s.error_message = "Le vendeur n'a pas de numéro Wave valide."
        s.save(update_fields=["status", "error_code", "error_message", "updated_at"])
        return s

    s.status = SettlementStatus.PROCESSING
    s.save(update_fields=["status", "updated_at"])

    try:
        result = wave.create_payout(
            receive_amount=s.net_amount,
            mobile=mobile,
            name=vendor.name[:255],
            client_reference=f"settle-{s.order.order_number}-{vendor.slug}"[:255],
            idempotency_key=str(s.idempotency_key),
            payment_reason=f"Zayan cmd {s.order.order_number}",
        )
    except wave.WaveError as e:
        # Transient (network / 5xx / rate limit) -> stay PROCESSING so a retry
        # re-uses the same idempotency key. Everything else -> FAILED.
        # insufficient-funds is treated as transient: when a payout fires right
        # after the buyer's payment, the funds may not be spendable yet.
        transient = e.code in (
            "too-many-requests", "service-unavailable", "internal-server-error", "insufficient-funds",
        ) or (e.http_status or 0) >= 500 or (e.http_status or 0) in (408, 429)
        s.status = SettlementStatus.PROCESSING if transient else SettlementStatus.FAILED
        s.error_code = e.code
        s.error_message = e.message or ""
        s.save(update_fields=["status", "error_code", "error_message", "updated_at"])
        logger.warning("Payout for %s failed (%s): %s", s, "transient" if transient else "final", e)
        if not transient:
            _alert(f"Versement vendeur ÉCHOUÉ · {s.order.order_number}",
                   f"{s.vendor.name} · {s.net_amount} XOF · {e.code}: {e.message}")
        return s

    return _apply_payout_result(s, result)


def _apply_payout_result(s, result):
    # 200 response can still carry a per-payout error.
    perr = result.get("payout_error")
    if perr:
        s.status = SettlementStatus.FAILED
        s.error_code = perr.get("error_code", "payout-error")
        s.error_message = perr.get("error_message", "")
        s.wave_payout_id = result.get("id", "") or s.wave_payout_id
        s.save(update_fields=["status", "error_code", "error_message", "wave_payout_id", "updated_at"])
        logger.warning("Payout error for %s: %s", s, perr)
        _alert(f"Versement vendeur ÉCHOUÉ · {s.order.order_number}",
               f"{s.vendor.name} · {s.net_amount} XOF · {s.error_code}: {s.error_message}")
        return s

    s.wave_payout_id = result.get("id", "") or s.wave_payout_id
    s.wave_fee = str(result.get("fee", "") or "")
    status = result.get("status")
    if status == "succeeded":
        # Passage à PAID conditionnel : si deux appels concurrents (webhook,
        # tâche de relance, suivi) voient tous deux « succeeded », un seul
        # fait la transition, donc boutique et cliente ne sont prévenues
        # qu'une fois.
        now = timezone.now()
        changed = (
            VendorSettlement.objects.filter(pk=s.pk)
            .exclude(status=SettlementStatus.PAID)
            .update(status=SettlementStatus.PAID, paid_at=now, wave_payout_id=s.wave_payout_id,
                    wave_fee=s.wave_fee, error_code="", error_message="", updated_at=now)
        )
        s.refresh_from_db()
        if changed:
            for notify in (whatsapp_service.notify_vendor_paid, whatsapp_service.notify_customer_shop_paid):
                try:
                    notify(s)
                except Exception:  # noqa: BLE001
                    logger.exception("%s failed for %s", notify.__name__, s)
    elif status == "processing":
        s.status = SettlementStatus.PROCESSING
        s.save(update_fields=["status", "wave_payout_id", "wave_fee", "updated_at"])
    else:  # failed
        s.status = SettlementStatus.FAILED
        s.error_code = "payout-failed"
        s.save(update_fields=["status", "wave_payout_id", "wave_fee", "error_code", "updated_at"])
    return s


def poll_settlement(settlement):
    """Refresh a PROCESSING settlement from Wave."""
    s = settlement
    if s.status != SettlementStatus.PROCESSING or not s.wave_payout_id:
        return s
    try:
        result = wave.get_payout(s.wave_payout_id)
    except wave.WaveError as e:
        logger.warning("poll payout %s: %s", s.wave_payout_id, e)
        return s
    return _apply_payout_result(s, result)


@transaction.atomic
def settle_order(order_number, *, require_delivered=True):
    """Build + execute settlements for one order. Returns the settlement rows."""
    order = Order.objects.select_for_update().get(order_number=order_number)
    rows = build_settlements(order, require_delivered=require_delivered)
    return [execute_settlement(r) for r in rows]


def settle_on_payment(order_id):
    """Pay every vendor on a just-paid ONLINE Wave order immediately, instead
    of waiting for delivery — see the call site in catalog.wave_views.
    _apply_checkout_result for why. POS Wave "orders" never reach here (no
    checkout session, no call site); this is online-only by construction.

    If the order is later cancelled/refunded, the vendor has already been
    paid — recovering that is a manual clawback via reverse_settlement, not
    something this function (or anything downstream of it) attempts
    automatically.
    """
    try:
        order = Order.objects.get(id=order_id)
    except Order.DoesNotExist:
        return []
    if order.payment_status != PaymentStatus.PAID or order.payment_method != PaymentMethod.WAVE:
        return []
    # Pas de raccourci « une boutique payée = commande réglée » : sur une
    # commande multi-boutiques, chaque versement est relancé tant qu'il n'est
    # pas payé (execute_settlement ignore ceux qui le sont déjà).
    return settle_order(order.order_number, require_delivered=False)


def settle_on_delivery(order):
    """Every vendor's slice of `order` is delivered — settle them all. Used by
    the staff "force settle" action and the cron safety net; the normal path is
    per-vendor via settle_vendor_on_delivery()."""
    if order.payment_status != PaymentStatus.PAID or order.payment_method != PaymentMethod.WAVE:
        logger.info("Order %s delivered but not paid online — no automatic payout.", order.order_number)
        return []
    return settle_order(order.order_number, require_delivered=True)


def _get_or_create_vendor_settlement(order, vendor):
    from decimal import Decimal as _D

    items = order.items.filter(product__vendor=vendor).exclude(status=OrderStatus.CANCELLED)
    gross = sum((_D(str(i.line_total)) for i in items), _D("0"))
    fee = _commission(gross, vendor)
    row, created = VendorSettlement.objects.get_or_create(
        order=order, vendor=vendor,
        defaults={"gross_amount": gross, "fee_amount": fee, "net_amount": gross - fee},
    )
    if created and fee > 0:
        _record_commission(row, gross, vendor)
    return row


@transaction.atomic
def settle_vendor_on_delivery(order_number, vendor_id):
    """One vendor's Delivery was marked DELIVERED — release that vendor's payout,
    independently of the other vendors on the order.

    Cash-on-delivery: no escrow money, so nothing is paid out automatically.
    """
    from vendors.models import Vendor

    order = Order.objects.select_for_update().get(order_number=order_number)
    try:
        vendor = Vendor.objects.get(id=vendor_id)
    except Vendor.DoesNotExist:
        return None

    if order.payment_status != PaymentStatus.PAID or order.payment_method != PaymentMethod.WAVE:
        logger.info("Order %s / %s delivered (cash) — no auto payout.", order_number, vendor_id)
        return None

    # Guard: this vendor's items must all be DELIVERED (not just one Delivery).
    statuses = set(
        order.items.filter(product__vendor=vendor)
        .exclude(status=OrderStatus.CANCELLED)
        .values_list("status", flat=True)
    )
    if statuses and statuses != {OrderStatus.DELIVERED}:
        return None

    row = _get_or_create_vendor_settlement(order, vendor)
    if row.status == SettlementStatus.PAID:
        return row
    return execute_settlement(row)


def auto_settle_order(order_number):
    """Safety-net settle for a Wave-paid, DELIVERED order whose payout didn't
    complete (settle_on_payment's background thread died, or a payout stuck
    on insufficient funds that can now go through). Requires DELIVERED here
    specifically as an extra, conservative bar for the cron sweep — the
    normal path (settle_on_payment) already pays out on payment alone and
    doesn't wait for this.

    Idempotent: safe to call repeatedly from cron.
    """
    try:
        order = Order.objects.get(order_number=order_number)
    except Order.DoesNotExist:
        return None
    if order.payment_method != PaymentMethod.WAVE or order.payment_status != PaymentStatus.PAID:
        return None
    if str(order.status).upper() != OrderStatus.DELIVERED:
        return None
    if order.settlements.filter(status=SettlementStatus.PAID).exists():
        return None
    logger.info("Auto-settling delivered order %s", order.order_number)
    return settle_order(order.order_number, require_delivered=True)


def reverse_settlement(settlement, *, reason="", actor=None):
    """Staff action: claw back an already-paid vendor payout via Wave's payout
    reversal. Used when a dispute is resolved in the buyer's favour after the
    vendor was settled."""
    s = settlement
    if s.status != SettlementStatus.PAID or not s.wave_payout_id:
        raise SettlementError("Ce règlement n'est pas payé — rien à reprendre.")
    try:
        result = wave.reverse_payout(s.wave_payout_id, str(s.idempotency_key))
    except wave.WaveError as e:
        s.error_code = e.code
        s.error_message = e.message or ""
        s.save(update_fields=["error_code", "error_message", "updated_at"])
        _alert(f"Reprise de versement échouée · {s.order.order_number}", str(e))
        raise SettlementError(f"Wave a refusé la reprise : {e}") from e
    s.status = SettlementStatus.REVERSED
    s.error_code = ""
    s.error_message = f"Repris — {reason}".strip(" —")
    s.save(update_fields=["status", "error_code", "error_message", "updated_at"])
    logger.info("Settlement %s reversed by %s: %s", s.pk, actor, reason)
    return result


def _alert(subject, detail=""):
    try:
        from catalog.services.ops_alerts import alert_ops
        alert_ops(subject, detail)
    except Exception:  # noqa: BLE001
        logger.exception("ops alert failed: %s", subject)

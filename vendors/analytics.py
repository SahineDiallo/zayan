"""Platform subscription analytics — MRR / ARR / churn / dunning.

All figures are derived from SubscriptionPayment rows (period_start/period_end
+ paid_at + amount + billing_period) and the live Vendor.subscription_status /
paid_until, so no separate event log is needed. Volumes are small; everything
is computed in Python.
"""

from collections import defaultdict
from datetime import timedelta

from django.utils import timezone

from catalog.models import Order, PaymentStatus
from vendors.models import SubscriptionPayment, SubscriptionPaymentStatus, Vendor
from vendors.plans import PLANS, VendorPlan, plan_config


def _monthly_value(amount, billing_period):
    """A payment's contribution to MRR."""
    return round(amount / 12) if billing_period == "YEAR" else amount


def _month_bounds(dt):
    start = dt.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    nxt = (start + timedelta(days=32)).replace(day=1)
    return start, nxt


def _iter_months(n):
    """Last n calendar months, oldest first, as (label 'YYYY-MM', start, end)."""
    now = timezone.now()
    cur, _ = _month_bounds(now)
    months = []
    for _ in range(n):
        s, e = _month_bounds(cur)
        months.append((s.strftime("%Y-%m"), s, e))
        cur = (s - timedelta(days=1)).replace(day=1)
    return list(reversed(months))


# ---------------------------------------------------------------- snapshot

def overview():
    now = timezone.now()
    m_start, _ = _month_bounds(now)

    vendors = list(Vendor.objects.all())
    by_status = defaultdict(list)
    for v in vendors:
        by_status[v.subscription_status].append(v)

    active = by_status.get("ACTIVE", [])
    trialing = by_status.get("TRIALING", [])
    past_due = by_status.get("PAST_DUE", [])
    canceled = by_status.get("CANCELED", [])

    def v_monthly(v):
        cfg = plan_config(v.plan)
        return _monthly_value(
            cfg["price_year"] if v.plan_billing_period == "YEAR" and cfg["price_year"] else cfg["price_month"],
            v.plan_billing_period,
        )

    mrr = sum(v_monthly(v) for v in active)
    trial_mrr = sum(v_monthly(v) for v in trialing)

    plan_mix = []
    for code in (VendorPlan.LINGUERE, VendorPlan.DALINCOR, VendorPlan.WURUS):
        members = [v for v in active if v.plan == code]
        plan_mix.append({
            "plan": code,
            "name": PLANS[code]["name"],
            "active": len(members),
            "mrr": sum(v_monthly(v) for v in members),
        })

    completed = SubscriptionPayment.objects.filter(status=SubscriptionPaymentStatus.COMPLETED)
    revenue_total = sum(p.amount for p in completed)
    revenue_month = sum(p.amount for p in completed if p.paid_at and p.paid_at >= m_start)

    # Trial conversion: vendors that ever had a completed payment vs vendors
    # whose trial has ended.
    ever_paid = set(completed.values_list("vendor_id", flat=True))
    trials_ended = [v for v in vendors if v.trial_ends_at and v.trial_ends_at < now]
    converted = [v for v in trials_ended if v.id in ever_paid]
    conv_rate = round(len(converted) / len(trials_ended) * 100, 1) if trials_ended else None

    # This-month movement from the timeseries tail.
    ts = timeseries(months=2)
    this_m = ts[-1] if ts else {}
    prev_m = ts[-2] if len(ts) > 1 else {}
    churn_rate = None
    if prev_m.get("active"):
        churn_rate = round((this_m.get("churned", 0) / prev_m["active"]) * 100, 1)

    return {
        "as_of": now,
        "mrr": mrr,
        "arr": mrr * 12,
        "arpa": round(mrr / len(active)) if active else 0,
        "counts": {
            "active": len(active),
            "trialing": len(trialing),
            "past_due": len(past_due),
            "canceled": len(canceled),
            "total": len(vendors),
        },
        "trial_mrr": trial_mrr,
        "trials_ending_7d": sum(
            1 for v in trialing if v.trial_ends_at and now <= v.trial_ends_at <= now + timedelta(days=7)
        ),
        "renewals_7d": sum(
            1 for v in active if v.paid_until and now <= v.paid_until <= now + timedelta(days=7)
        ),
        "revenue_month": revenue_month,
        "revenue_total": revenue_total,
        "new_mrr_month": this_m.get("new_mrr", 0),
        "churned_mrr_month": this_m.get("churned_mrr", 0),
        "net_new_mrr_month": this_m.get("new_mrr", 0) - this_m.get("churned_mrr", 0),
        "churn_rate_month": churn_rate,
        "trial_conversion_rate": conv_rate,
        "plan_mix": plan_mix,
        # marketplace context (GMV) so the platform picture isn't only subs
        "gmv_month": _gmv_month(m_start),
    }


def _gmv_month(m_start):
    paid = Order.objects.filter(payment_status=PaymentStatus.PAID, paid_at__gte=m_start)
    return sum((o.subtotal or 0) for o in paid)


# ---------------------------------------------------------------- timeseries

def timeseries(months=12):
    completed = list(
        SubscriptionPayment.objects.filter(status=SubscriptionPaymentStatus.COMPLETED)
        .exclude(period_start=None).exclude(period_end=None)
    )
    # first completed payment per vendor (for "new")
    first_paid = {}
    for p in sorted(completed, key=lambda x: x.paid_at or x.created_at):
        first_paid.setdefault(p.vendor_id, p.paid_at or p.created_at)

    rows = []
    prev_covered = set()
    prev_covered_val = {}
    for label, s, e in _iter_months(months):
        covered = {}  # vendor_id -> monthly value (last payment covering the month wins)
        for p in completed:
            if p.period_start < e and p.period_end > s:
                covered[p.vendor_id] = _monthly_value(p.amount, p.billing_period)

        new_ids = {vid for vid in covered if vid not in prev_covered}
        churned_ids = {vid for vid in prev_covered if vid not in covered}
        revenue = sum(p.amount for p in completed if p.paid_at and s <= p.paid_at < e)

        rows.append({
            "month": label,
            "mrr": sum(covered.values()),
            "active": len(covered),
            "new": len(new_ids),
            "churned": len(churned_ids),
            "new_mrr": sum(covered[v] for v in new_ids),
            "churned_mrr": sum(prev_covered_val.get(v, 0) for v in churned_ids),
            "revenue": revenue,
        })
        prev_covered = set(covered)
        prev_covered_val = covered
    return rows


# ---------------------------------------------------------------- dunning

def _contact(v):
    return {
        "name": v.name, "slug": v.slug,
        "phone": v.phone, "whatsapp": v.whatsapp_number, "email": v.email,
        "last_reminded_at": v.last_reminded_at,
    }


def relances():
    now = timezone.now()
    last_pay = {}
    for p in SubscriptionPayment.objects.filter(status=SubscriptionPaymentStatus.COMPLETED).order_by("paid_at"):
        last_pay[p.vendor_id] = p.paid_at

    past_due, trial_ending, renewals = [], [], []
    for v in Vendor.objects.all():
        cfg = plan_config(v.plan)
        base = {
            "vendor_id": str(v.id), **_contact(v),
            "plan": v.plan, "plan_name": cfg["name"],
            "price_month": cfg["price_month"],
        }
        if v.subscription_status == "PAST_DUE":
            until = v.access_until
            past_due.append({**base,
                             "ended_at": until,
                             "days_overdue": (now - until).days if until else None,
                             "last_payment_at": last_pay.get(v.id)})
        elif v.subscription_status == "TRIALING" and v.trial_ends_at and v.trial_ends_at <= now + timedelta(days=3):
            trial_ending.append({**base,
                                 "trial_ends_at": v.trial_ends_at,
                                 "days_left": (v.trial_ends_at - now).days})
        elif v.subscription_status == "ACTIVE" and v.paid_until and v.paid_until <= now + timedelta(days=7):
            renewals.append({**base,
                             "paid_until": v.paid_until,
                             "days_left": (v.paid_until - now).days})

    failed_payments = [
        {"id": str(p.id), "vendor": p.vendor.name, "vendor_id": str(p.vendor_id),
         "amount": p.amount, "plan": p.plan, "billing_period": p.billing_period,
         "status": p.status, "created_at": p.created_at}
        for p in SubscriptionPayment.objects.filter(
            status__in=[SubscriptionPaymentStatus.FAILED, SubscriptionPaymentStatus.CANCELLED],
            created_at__gte=now - timedelta(days=30),
        ).select_related("vendor").order_by("-created_at")
    ]

    failed_sweeps = [
        {"id": str(p.id), "vendor": p.vendor.name, "amount": p.amount,
         "payout_status": p.payout_status, "payout_error": p.payout_error,
         "paid_at": p.paid_at}
        for p in SubscriptionPayment.objects.filter(status=SubscriptionPaymentStatus.COMPLETED)
        .exclude(payout_status=SubscriptionPaymentStatus.COMPLETED)
        .select_related("vendor").order_by("-paid_at")
    ]

    return {
        "past_due": sorted(past_due, key=lambda r: r["days_overdue"] or 0, reverse=True),
        "trial_ending": sorted(trial_ending, key=lambda r: r["days_left"]),
        "renewals_upcoming": sorted(renewals, key=lambda r: r["days_left"]),
        "failed_payments": failed_payments,
        "failed_sweeps": failed_sweeps,
    }

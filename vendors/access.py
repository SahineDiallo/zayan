"""Single source of truth for vendor-staff access checks.

Consolidates what used to be seven near-identical `_check_vendor_ownership`
methods scattered across vendors/views.py and catalog/views.py. That
duplication was low-risk while the logic was a one-line existence check;
now that it's real per-section access control (owner bypass + permission
flags), copy-pasting it seven times by hand is a real drift risk — one
call site.
"""

from rest_framework.exceptions import PermissionDenied
from django.db.models import Q

from .models import Vendor, VendorStaff, VendorStaffRole
from .plans import SubscriptionStatus


def is_dashboard_locked(vendor):
    """True once a vendor's subscription has lapsed past the grace window
    (subscription_status=PAST_DUE) — at that point the dashboard itself is
    gated shut (not just storefront visibility, which was the prior
    behaviour), until the vendor pays to reactivate. Diankh Bi vendors can
    never reach PAST_DUE (see check_subscriptions.py), so this is naturally
    a no-op for them."""
    return bool(vendor) and vendor.subscription_status == SubscriptionStatus.PAST_DUE


class VendorPermission:
    """Flag codes — must match VendorStaff field names exactly."""

    PRODUCTS = "can_manage_products"
    ORDERS = "can_manage_orders"
    SETTINGS = "can_manage_settings"
    STOREFRONT = "can_manage_storefront"
    POS = "can_use_pos"
    EXPENSES = "can_manage_expenses"


def _get_staff_row(user, vendor):
    if not vendor or not user or not user.is_authenticated:
        return None
    return VendorStaff.objects.filter(vendor=vendor, user=user, suspended_at__isnull=True).first()


def has_vendor_access(user, vendor, permission_code):
    """Admin, OR vendor OWNER (any flag bypassed), OR a STAFF row with
    permission_code=True — but locked out entirely (staff/owner alike) once
    the vendor's subscription is PAST_DUE, admin bypass excepted (support
    must still be able to act on a locked vendor's behalf)."""
    if not vendor or not user or not user.is_authenticated:
        return False
    if user.is_staff:
        return True
    if is_dashboard_locked(vendor):
        return False
    staff = _get_staff_row(user, vendor)
    if staff is None:
        return False
    if staff.role == VendorStaffRole.OWNER:
        return True
    return bool(getattr(staff, permission_code, False))


def require_vendor_access(user, vendor, permission_code, *, message=None):
    if not has_vendor_access(user, vendor, permission_code):
        raise PermissionDenied(message or "Vous n'êtes pas autorisé à effectuer cette action sur cette boutique.")


def require_vendor_owner(user, vendor, *, message=None):
    """Owner/admin only, no flag bypass — team management stays a hard rule,
    never toggleable (letting a non-owner grant/revoke access, including
    their own, is a privilege-escalation risk out of scope to mitigate).
    Deliberately NOT gated by is_dashboard_locked: this is also used by the
    subscription payment endpoints themselves, which a locked-out owner must
    still be able to reach to pay and reactivate."""
    if user and user.is_staff:
        return
    staff = _get_staff_row(user, vendor)
    if staff is None or staff.role != VendorStaffRole.OWNER:
        raise PermissionDenied(message or "Seul(e) le/la propriétaire peut gérer l'équipe de cette boutique.")


def my_vendor_ids(user):
    """Every vendor id `user` staffs (any role/flag), admin sees all —
    excluding any vendor currently locked for a lapsed subscription. Powers
    the plain "vendors I work at" lookups (dashboard product/order lists,
    `/vendors/mine/`) that aren't gated by one specific permission flag."""
    if not user or not user.is_authenticated:
        return Vendor.objects.none().values_list("id", flat=True)
    if user.is_staff:
        return Vendor.objects.values_list("id", flat=True)
    return (
        Vendor.objects.filter(staff__user=user, staff__suspended_at__isnull=True)
        .exclude(subscription_status=SubscriptionStatus.PAST_DUE)
        .values_list("id", flat=True)
        .distinct()
    )


def permitted_vendor_ids(user, permission_code):
    """Vendor ids where `user` may act under permission_code — powers the
    multi-vendor aggregate endpoints (bulk/inventory) that have no single
    object to check against. Excludes any vendor currently locked out for a
    lapsed subscription, same rule as has_vendor_access."""
    if not user or not user.is_authenticated:
        return Vendor.objects.none().values_list("id", flat=True)
    if user.is_staff:
        return Vendor.objects.values_list("id", flat=True)
    q = Q(staff__user=user, staff__role=VendorStaffRole.OWNER) | Q(
        staff__user=user, staff__suspended_at__isnull=True, **{f"staff__{permission_code}": True}
    )
    return (
        Vendor.objects.filter(q)
        .exclude(subscription_status=SubscriptionStatus.PAST_DUE)
        .values_list("id", flat=True)
        .distinct()
    )

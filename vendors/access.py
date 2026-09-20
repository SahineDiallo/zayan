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
    return VendorStaff.objects.filter(vendor=vendor, user=user).first()


def has_vendor_access(user, vendor, permission_code):
    """Admin, OR vendor OWNER (any flag bypassed), OR a STAFF row with
    permission_code=True."""
    if not vendor or not user or not user.is_authenticated:
        return False
    if user.is_staff:
        return True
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
    their own, is a privilege-escalation risk out of scope to mitigate)."""
    if user and user.is_staff:
        return
    staff = _get_staff_row(user, vendor)
    if staff is None or staff.role != VendorStaffRole.OWNER:
        raise PermissionDenied(message or "Seul(e) le/la propriétaire peut gérer l'équipe de cette boutique.")


def permitted_vendor_ids(user, permission_code):
    """Vendor ids where `user` may act under permission_code — powers the
    multi-vendor aggregate endpoints (bulk/inventory) that have no single
    object to check against."""
    if not user or not user.is_authenticated:
        return Vendor.objects.none().values_list("id", flat=True)
    if user.is_staff:
        return Vendor.objects.values_list("id", flat=True)
    q = Q(staff__user=user, staff__role=VendorStaffRole.OWNER) | Q(
        staff__user=user, **{f"staff__{permission_code}": True}
    )
    return Vendor.objects.filter(q).values_list("id", flat=True).distinct()

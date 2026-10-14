from rest_framework import permissions

from .access import is_dashboard_locked
from .models import VendorStaff


class IsVendorStaffOrReadOnly(permissions.BasePermission):
    """Anyone can read; only a vendor's own staff (or an admin) can write to
    it. A read by the vendor's OWN staff (dashboard self-view, not a
    stranger's anonymous storefront browsing) is also blocked once that
    vendor is locked for a lapsed subscription — admin bypass excepted."""

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        if request.user.is_authenticated and request.user.is_staff:
            return True
        is_own_staff = bool(
            request.user
            and request.user.is_authenticated
            and VendorStaff.objects.filter(vendor=obj, user=request.user).exists()
        )
        if is_own_staff and is_dashboard_locked(obj):
            return False
        if request.method in permissions.SAFE_METHODS:
            return True
        return is_own_staff

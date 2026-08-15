from rest_framework import permissions

from .models import VendorStaff


class IsVendorStaffOrReadOnly(permissions.BasePermission):
    """Anyone can read; only a vendor's own staff (or an admin) can write to it."""

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        if request.user.is_staff:
            return True
        return VendorStaff.objects.filter(vendor=obj, user=request.user).exists()

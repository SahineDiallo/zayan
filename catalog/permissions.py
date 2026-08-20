from rest_framework import permissions

from vendors.models import VendorStaff


def _is_vendor_staff(user, vendor):
    if not vendor:
        return False
    return bool(user.is_staff or VendorStaff.objects.filter(vendor=vendor, user=user).exists())


class IsProductVendorStaffOrReadOnly(permissions.BasePermission):
    """Anyone can read; only the owning vendor's staff (or an admin) can write.

    Mirrors vendors.permissions.IsVendorStaffOrReadOnly, but the object being
    checked is a Product/ProductVariant/ProductImage, not a Vendor itself, so
    ownership is resolved through .vendor / .product.vendor instead of obj.
    """

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        vendor = getattr(obj, "vendor", None)
        if vendor is None:
            product = getattr(obj, "product", None)
            vendor = getattr(product, "vendor", None)
        return _is_vendor_staff(request.user, vendor)


class IsVendorForCreateElseAdmin(permissions.BasePermission):
    """Shared master data (attributes/values): anyone can read, any vendor
    can add new ones, but only staff can change/remove existing ones — a
    careless or malicious vendor editing shared data would corrupt every
    other vendor's variants that reference it.
    """

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method == "POST":
            return request.user.is_staff or request.user.role == "VENDOR"
        return request.user.is_staff

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_staff)

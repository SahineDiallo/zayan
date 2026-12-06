from rest_framework import permissions

from vendors.access import VendorPermission, has_vendor_access, is_dashboard_locked
from vendors.models import VendorStaff


class IsProductVendorStaffOrReadOnly(permissions.BasePermission):
    """Anyone can read; only the owning vendor's staff (or an admin) can write.

    Mirrors vendors.permissions.IsVendorStaffOrReadOnly, but the object being
    checked is a Product/ProductVariant/ProductImage, not a Vendor itself, so
    ownership is resolved through .vendor / .product.vendor instead of obj.
    A read by the vendor's OWN staff is also blocked while that vendor is
    locked for a lapsed subscription — a stranger's anonymous storefront
    read of the same product is untouched.
    """

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        vendor = getattr(obj, "vendor", None)
        if vendor is None:
            product = getattr(obj, "product", None)
            vendor = getattr(product, "vendor", None)
        is_own_staff = bool(
            request.user
            and request.user.is_authenticated
            and not request.user.is_staff
            and VendorStaff.objects.filter(vendor=vendor, user=request.user).exists()
        )
        if is_own_staff and is_dashboard_locked(vendor):
            return False
        if request.method in permissions.SAFE_METHODS:
            return True
        return has_vendor_access(request.user, vendor, VendorPermission.PRODUCTS)


class IsOrderParticipant(permissions.BasePermission):
    """create (guest checkout) and retrieve are open at this layer — retrieve's
    real gating happens in has_object_permission, since order_number doubles
    as a guest's bearer token for looking up their own just-placed order.
    Everything else (list, update, destroy) requires authentication, and
    update/destroy on the Order resource itself is staff-only: vendors change
    fulfillment through OrderItem, never Order directly.
    """

    def has_permission(self, request, view):
        if view.action in ("create", "retrieve"):
            return True
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        if view.action == "retrieve":
            user = request.user
            if not (user and user.is_authenticated):
                return True  # guest bearer-token lookup by order_number
            if user.is_staff or obj.user_id == user.id:
                return True
            return VendorStaff.objects.filter(
                user=user, suspended_at__isnull=True, vendor__products__order_items__order=obj
            ).exists()
        # update / partial_update / destroy on the Order resource itself.
        return bool(request.user and request.user.is_staff)


class IsOrderItemVendorStaffOrAdmin(permissions.BasePermission):
    """Only the owning vendor's staff (or an admin) may update an OrderItem's
    fulfillment status — resolved via obj.product.vendor, same shape as
    IsProductVendorStaffOrReadOnly.
    """

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        return has_vendor_access(request.user, obj.product.vendor, VendorPermission.ORDERS)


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


class IsAdminOrReadOnly(permissions.BasePermission):
    """Anyone may read; only staff may write."""

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_staff)

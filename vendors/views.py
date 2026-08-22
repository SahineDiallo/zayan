from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response

from .models import Vendor, VendorBanner, VendorDeliveryZone, VendorStaff, VendorStaffRole
from .permissions import IsVendorStaffOrReadOnly
from .serializers import (
    VendorApplicationSerializer,
    VendorBannerWriteSerializer,
    VendorDeliveryZoneWriteSerializer,
    VendorPublicSerializer,
    VendorSelfSerializer,
)


class VendorViewSet(viewsets.ModelViewSet):
    lookup_field = "slug"
    permission_classes = [IsVendorStaffOrReadOnly]

    def get_queryset(self):
        user = self.request.user
        base = Vendor.objects.all().prefetch_related("delivery_zones")
        if user.is_authenticated:
            if user.is_staff:
                return base
            # A vendor can always see their own shop, even pending/rejected/suspended.
            return base.filter(Q(status="APPROVED") | Q(staff__user=user)).distinct()
        return base.filter(status="APPROVED")

    def get_serializer_class(self):
        if self.action == "create":
            return VendorApplicationSerializer
        if self.action in ("update", "partial_update", "mine"):
            return VendorSelfSerializer
        if self.action == "retrieve":
            vendor = self.get_object() if self.kwargs.get(self.lookup_url_kwarg or self.lookup_field) else None
            user = self.request.user
            if vendor and user.is_authenticated and (
                user.is_staff or VendorStaff.objects.filter(vendor=vendor, user=user).exists()
            ):
                return VendorSelfSerializer
        return VendorPublicSerializer

    def perform_create(self, serializer):
        vendor = serializer.save()
        VendorStaff.objects.create(vendor=vendor, user=self.request.user, role=VendorStaffRole.OWNER)
        user = self.request.user
        if user.role != "VENDOR":
            user.role = "VENDOR"
            user.save(update_fields=["role"])

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def mine(self, request):
        vendors = Vendor.objects.filter(staff__user=request.user).distinct()
        serializer = VendorSelfSerializer(vendors, many=True, context={"request": request})
        return Response(serializer.data)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminUser])
    def approve(self, request, slug=None):
        vendor = self.get_object()
        vendor.status = "APPROVED"
        vendor.approved_at = timezone.now()
        vendor.approved_by = request.user
        vendor.rejection_reason = ""
        vendor.save(update_fields=["status", "approved_at", "approved_by", "rejection_reason"])
        return Response(VendorSelfSerializer(vendor).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminUser])
    def reject(self, request, slug=None):
        vendor = self.get_object()
        vendor.status = "REJECTED"
        vendor.rejection_reason = request.data.get("rejection_reason", "")
        vendor.save(update_fields=["status", "rejection_reason"])
        return Response(VendorSelfSerializer(vendor).data)


class VendorDeliveryZoneViewSet(viewsets.ModelViewSet):
    """A vendor's own delivery zones — the vendor picks the zone and its fee."""

    serializer_class = VendorDeliveryZoneWriteSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return VendorDeliveryZone.objects.all()
        return VendorDeliveryZone.objects.filter(vendor__staff__user=user)

    def _check_vendor_ownership(self, vendor):
        user = self.request.user
        if user.is_staff or VendorStaff.objects.filter(vendor=vendor, user=user).exists():
            return
        raise PermissionDenied("Vous n'êtes pas autorisé à modifier cette boutique.")

    def perform_create(self, serializer):
        vendor = get_object_or_404(Vendor, pk=self.request.data.get("vendor"))
        self._check_vendor_ownership(vendor)
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        self._check_vendor_ownership(serializer.instance.vendor)
        serializer.save()

    def perform_destroy(self, instance):
        self._check_vendor_ownership(instance.vendor)
        instance.delete()


class VendorBannerViewSet(viewsets.ModelViewSet):
    """A vendor's own storefront hero banners — capped at 5, mirroring the
    ProductVideo cap for the same "supplementary media list" role."""

    MAX_BANNERS_PER_VENDOR = 5
    serializer_class = VendorBannerWriteSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return VendorBanner.objects.all()
        return VendorBanner.objects.filter(vendor__staff__user=user)

    def _check_vendor_ownership(self, vendor):
        user = self.request.user
        if user.is_staff or VendorStaff.objects.filter(vendor=vendor, user=user).exists():
            return
        raise PermissionDenied("Vous n'êtes pas autorisé à modifier cette boutique.")

    def perform_create(self, serializer):
        vendor = get_object_or_404(Vendor, pk=self.request.data.get("vendor"))
        self._check_vendor_ownership(vendor)
        if vendor.banners.count() >= self.MAX_BANNERS_PER_VENDOR:
            raise ValidationError(f"Maximum {self.MAX_BANNERS_PER_VENDOR} bannières par boutique.")
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        self._check_vendor_ownership(serializer.instance.vendor)
        serializer.save()

    def perform_destroy(self, instance):
        self._check_vendor_ownership(instance.vendor)
        instance.delete()

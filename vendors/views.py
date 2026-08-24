import secrets

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response

from accounts.models import Role
from accounts.serializers import RegisterSerializer

from .models import Vendor, VendorBanner, VendorDeliveryZone, VendorStaff, VendorStaffRole
from .permissions import IsVendorStaffOrReadOnly
from .serializers import (
    VendorApplicationSerializer,
    VendorBannerWriteSerializer,
    VendorDeliveryZoneWriteSerializer,
    VendorPublicSerializer,
    VendorSelfSerializer,
    VendorStaffInviteSerializer,
    VendorStaffSerializer,
)

User = get_user_model()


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
        VendorStaff.objects.create(
            vendor=vendor, user=self.request.user, role=VendorStaffRole.OWNER, invited_by=self.request.user
        )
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


class VendorStaffViewSet(viewsets.ModelViewSet):
    """A vendor's team — who can manage the store. v1 is deliberately flat:
    every staff member gets identical full access (every ownership check in
    this codebase is existence-only, not role-based); `role` exists purely
    to label the founding owner and protect them from being removed."""

    MAX_STAFF_PER_VENDOR = 3
    serializer_class = VendorStaffSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_queryset(self):
        user = self.request.user
        qs = VendorStaff.objects.select_related("user", "vendor")
        if user.is_staff:
            return qs
        return qs.filter(vendor__staff__user=user)

    def _check_vendor_ownership(self, vendor):
        user = self.request.user
        if user.is_staff or VendorStaff.objects.filter(vendor=vendor, user=user).exists():
            return
        raise PermissionDenied("Vous n'êtes pas autorisé à gérer l'équipe de cette boutique.")

    def create(self, request, *args, **kwargs):
        vendor = get_object_or_404(Vendor, pk=request.data.get("vendor"))
        self._check_vendor_ownership(vendor)

        if vendor.staff.count() >= self.MAX_STAFF_PER_VENDOR:
            raise ValidationError(f"Maximum {self.MAX_STAFF_PER_VENDOR} membres par boutique.")

        invite = VendorStaffInviteSerializer(data=request.data)
        invite.is_valid(raise_exception=True)
        phone = invite.validated_data["phone"]
        first_name = invite.validated_data["first_name"]
        last_name = invite.validated_data["last_name"]

        existing_user = User.objects.filter(phone=phone).first()
        temporary_password = None

        if existing_user:
            if VendorStaff.objects.filter(vendor=vendor, user=existing_user).exists():
                raise ValidationError("Ce membre fait déjà partie de votre équipe.")
            member_user = existing_user
        else:
            username = RegisterSerializer._generate_username(first_name, last_name)
            member_user = User(
                username=username, phone=phone, first_name=first_name, last_name=last_name, role=Role.VENDOR,
            )
            # Generated, not user-chosen — validate defensively and regenerate
            # on the rare rejection rather than trusting secrets.token_urlsafe
            # blindly against AUTH_PASSWORD_VALIDATORS.
            for _ in range(5):
                candidate = secrets.token_urlsafe(9)
                try:
                    validate_password(candidate, user=member_user)
                except DjangoValidationError:
                    continue
                temporary_password = candidate
                break
            if temporary_password is None:
                raise ValidationError("Impossible de générer un mot de passe temporaire, réessayez.")
            member_user.set_password(temporary_password)
            member_user.save()

        staff = VendorStaff.objects.create(
            vendor=vendor, user=member_user, role=VendorStaffRole.STAFF, invited_by=request.user
        )
        data = VendorStaffSerializer(staff).data
        if temporary_password:
            data["temporary_password"] = temporary_password
        return Response(data, status=201)

    def perform_destroy(self, instance):
        vendor = instance.vendor
        self._check_vendor_ownership(vendor)

        user = self.request.user
        is_self = instance.user_id == user.id
        is_owner = vendor.staff.filter(user=user, role=VendorStaffRole.OWNER).exists()
        if not is_self and not (user.is_staff or is_owner):
            raise PermissionDenied("Seul le propriétaire peut retirer un autre membre.")

        if instance.role == VendorStaffRole.OWNER and vendor.staff.filter(role=VendorStaffRole.OWNER).count() == 1:
            raise ValidationError("Impossible de retirer le dernier propriétaire de la boutique.")

        instance.delete()

import secrets

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count, Max, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import MethodNotAllowed, NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticated
from rest_framework.response import Response

from accounts.models import Role
from accounts.serializers import RegisterSerializer

from .entitlements import check_limit, usage, used_count
from .access import VendorPermission, my_vendor_ids, require_vendor_access, require_vendor_owner
from .models import Vendor, VendorBanner, VendorDeliveryZone, VendorOnboarding, VendorStaff, VendorStaffRole, VendorStatus, VendorTestimonial
from .plans import public_plans
from .permissions import IsVendorStaffOrReadOnly
from .onboarding import onboarding_state
from .subdomains import subdomain_slug_base, unique_shop_slug
from .serializers import (
    VendorApplicationSerializer,
    VendorBannerWriteSerializer,
    VendorDeliveryZoneWriteSerializer,
    VendorPublicSerializer,
    VendorSelfSerializer,
    VendorStaffInviteSerializer,
    VendorStaffPermissionsSerializer,
    VendorStaffSerializer,
    VendorTestimonialWriteSerializer,
)

User = get_user_model()


def public_vendors(queryset=None):
    """Boutiques visibles du public : approuvées, allumées par le marchand et
    abonnement à jour. Partagé par la liste des boutiques et le plan du site
    (public_vendor_sitemap), pour qu'ils ne divergent jamais."""
    queryset = Vendor.objects.all() if queryset is None else queryset
    return queryset.filter(status="APPROVED", is_active=True).exclude(
        subscription_status__in=["PAST_DUE", "CANCELED"]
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
            # A vendor can always see their own shop, even pending / rejected /
            # suspended / deactivated — EXCEPT once locked for a lapsed
            # subscription (my_vendor_ids excludes PAST_DUE), at which point
            # even their own dashboard view of the shop is gated shut.
            return base.filter(Q(status="APPROVED") | Q(id__in=my_vendor_ids(user))).distinct()
        # Public: approved, active (vendor's own switch), AND subscription not lapsed.
        return public_vendors(base)

    @action(detail=False, methods=["get"], url_path="slug-check", permission_classes=[IsAuthenticated])
    def slug_check(self, request):
        """Adresse de site proposée à l'assistant (spec D2 §3.2) : normalisée, libre ou
        non. Avec `name`, dit aussi si le nom est libre (il est unique sur Zayan)."""
        slug = subdomain_slug_base(str(request.query_params.get("slug", "")))
        available = not Vendor.objects.filter(slug=slug).exists()
        name = str(request.query_params.get("name", "")).strip()
        return Response({
            "slug": slug,
            "available": available,
            "suggestion": None if available else unique_shop_slug(slug),
            "name_available": not (name and Vendor.objects.filter(name=name).exists()),
        })

    def create(self, request, *args, **kwargs):
        # Un compte inscrit par e-mail n'ouvre de boutique qu'après avoir saisi son code (spec D2 §2.2).
        if request.user.is_authenticated and not request.user.email_verified:
            raise PermissionDenied("Confirmez votre adresse e-mail avant de créer votre boutique.")
        return super().create(request, *args, **kwargs)

    def get_serializer_class(self):
        if self.action == "create":
            return VendorApplicationSerializer
        if self.action in ("update", "partial_update", "mine"):
            return VendorSelfSerializer
        if self.action == "retrieve":
            vendor = self.get_object() if self.kwargs.get(self.lookup_url_kwarg or self.lookup_field) else None
            user = self.request.user
            if vendor and user.is_authenticated and (
                user.is_staff
                or VendorStaff.objects.filter(vendor=vendor, user=user, suspended_at__isnull=True).exists()
            ):
                return VendorSelfSerializer
        return VendorPublicSerializer

    # Vendor.update()/partial_update() write both Paramètres fields and Ma
    # boutique fields through this one endpoint/serializer — split by which
    # fields the request actually touches so each area's permission is
    # required independently. Only PATCH is used by the frontend today; a
    # full PUT would correctly require both.
    _SETTINGS_FIELDS = {
        "name", "description", "phone", "email", "wave_number", "whatsapp_number",
        "ninea", "rccm", "legal_address", "default_tva_rate",
        "is_active", "default_delivery_fee", "logo", "banner",
    }
    _STOREFRONT_FIELDS = {
        "storefront_template", "storefront_headline", "storefront_subheadline", "featured_product_ids",
    }

    def perform_create(self, serializer):
        vendor = serializer.save()
        VendorStaff.objects.create(
            vendor=vendor, user=self.request.user, role=VendorStaffRole.OWNER, invited_by=self.request.user,
            can_manage_products=True, can_manage_orders=True, can_manage_settings=True, can_manage_storefront=True,
        )
        user = self.request.user
        if user.role != "VENDOR":
            user.role = "VENDOR"
            user.save(update_fields=["role"])

    def perform_update(self, serializer):
        vendor = serializer.instance
        submitted = set(self.request.data.keys())
        if submitted & self._SETTINGS_FIELDS:
            require_vendor_access(
                self.request.user, vendor, VendorPermission.SETTINGS,
                message="Vous n'êtes pas autorisé à modifier les paramètres de cette boutique.",
            )
        if submitted & self._STOREFRONT_FIELDS:
            require_vendor_access(
                self.request.user, vendor, VendorPermission.STOREFRONT,
                message="Vous n'êtes pas autorisé à modifier la vitrine de cette boutique.",
            )
        serializer.save()

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def mine(self, request):
        """Deliberately NOT filtered by my_vendor_ids (unlike get_queryset
        above) — this is the one dashboard read a locked-out (PAST_DUE)
        vendor must still reach, since the frontend dashboard shell reads
        subscription_status from here to decide whether to show the
        reactivation paywall at all. Locking this too would hide the very
        state the paywall needs to render."""
        vendors = Vendor.objects.filter(staff__user=request.user, staff__suspended_at__isnull=True).distinct()
        if not vendors:
            # Seulement des places suspendues : on dit pourquoi au lieu
            # d'envoyer l'employé vers la création d'une boutique.
            row = VendorStaff.objects.filter(user=request.user, suspended_at__isnull=False).select_related("vendor").first()
            if row:
                return Response({
                    "code": "staff_suspended",
                    "detail": f"Votre accès à {row.vendor.name} est suspendu : son offre ne compte plus assez "
                              "de places. Voyez avec la propriétaire.",
                }, status=403)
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

    def destroy(self, request, *args, **kwargs):
        # A hard delete here would cascade-destroy every order, invoice and
        # settlement tied to this vendor with no confirmation and no way
        # back — never expose it. Account closure is the close_account
        # action below (soft: is_active=False + status=CLOSED, nothing is
        # deleted). Kept as a 405 rather than removing the route so a stray
        # client call gets an explicit, diagnosable error instead of a 404.
        raise MethodNotAllowed("DELETE", detail="Utilisez /close/ pour fermer une boutique — la suppression définitive n'est pas proposée.")

    @action(detail=True, methods=["post"])
    def close(self, request, slug=None):
        """Vendor-initiated account closure (the settings 'danger zone').
        Soft only: hides the shop everywhere is_active already does, plus
        marks status=CLOSED so it can't be silently re-activated by flipping
        is_active back on, and can't be missed in an admin review. Nothing
        about the vendor's products/orders/invoices is touched or deleted."""
        vendor = self.get_object()
        require_vendor_owner(
            request.user, vendor,
            message="Seul(e) le/la propriétaire peut fermer cette boutique.",
        )
        vendor.status = VendorStatus.CLOSED
        vendor.is_active = False
        vendor.closed_at = timezone.now()
        vendor.save(update_fields=["status", "is_active", "closed_at", "updated_at"])
        return Response(VendorSelfSerializer(vendor, context={"request": request}).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def request_reactivation(self, request, slug=None):
        """Step 1 of restoring a self-closed shop: the returning owner types
        the WhatsApp number on file, and if it matches, a 6-digit code is
        sent to that same number — proving they still control it, not just
        the Google account, before anything is reopened."""
        from catalog.services.whatsapp import SendmakoService, normalize_senegal_phone
        from .models import VendorReactivationCode

        vendor = self.get_object()
        require_vendor_owner(
            request.user, vendor,
            message="Seul(e) le/la propriétaire peut réactiver cette boutique.",
        )
        if vendor.status != VendorStatus.CLOSED:
            raise ValidationError("Cette boutique n'est pas fermée.")
        if not vendor.whatsapp_number:
            raise ValidationError(
                "Aucun numéro WhatsApp n'est enregistré pour cette boutique. Contactez le support Zayan."
            )

        submitted = normalize_senegal_phone(request.data.get("whatsapp_number"))
        on_file = normalize_senegal_phone(vendor.whatsapp_number)
        if not submitted or submitted != on_file:
            raise ValidationError({"whatsapp_number": "Ce numéro ne correspond pas à celui enregistré pour cette boutique."})

        code = f"{secrets.randbelow(1_000_000):06d}"
        VendorReactivationCode.objects.update_or_create(
            vendor=vendor,
            defaults={"code": code, "expires_at": timezone.now() + timezone.timedelta(minutes=10), "attempts": 0},
        )
        sent = SendmakoService().send_text(
            vendor.whatsapp_number,
            f"Votre code de réactivation Zayan : {code}\nValable 10 minutes.",
        )
        if not sent:
            raise ValidationError("Impossible d'envoyer le code WhatsApp pour le moment. Réessayez dans un instant.")
        return Response({"detail": "Code envoyé."})

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def confirm_reactivation(self, request, slug=None):
        """Step 2: checks the code the owner just received and, if correct,
        restores the shop to exactly the state close() took it out of."""
        from .models import VendorReactivationCode

        vendor = self.get_object()
        require_vendor_owner(
            request.user, vendor,
            message="Seul(e) le/la propriétaire peut réactiver cette boutique.",
        )
        if vendor.status != VendorStatus.CLOSED:
            raise ValidationError("Cette boutique n'est pas fermée.")

        try:
            record = vendor.reactivation_code
        except VendorReactivationCode.DoesNotExist:
            raise ValidationError("Demandez d'abord un code de réactivation.")

        if timezone.now() > record.expires_at:
            record.delete()
            raise ValidationError("Ce code a expiré. Demandez-en un nouveau.")
        if record.attempts >= 5:
            record.delete()
            raise ValidationError("Trop de tentatives. Demandez un nouveau code.")

        submitted_code = (request.data.get("code") or "").strip()
        if submitted_code != record.code:
            record.attempts += 1
            record.save(update_fields=["attempts", "updated_at"])
            raise ValidationError({"code": "Code incorrect."})

        record.delete()
        vendor.status = VendorStatus.APPROVED
        vendor.is_active = True
        vendor.closed_at = None
        vendor.save(update_fields=["status", "is_active", "closed_at", "updated_at"])
        return Response(VendorSelfSerializer(vendor, context={"request": request}).data)

    @action(detail=True, methods=["get"])
    def categories(self, request, slug=None):
        """The real categories this vendor's own products belong to, one tile
        per category with a product count — powers the Cosmika theme's
        category showcase. No new vendor field to maintain: it's just a live
        read of their catalog. GET is a SAFE_METHOD so IsVendorStaffOrReadOnly
        already lets anyone call this for an approved vendor."""
        from catalog.models import Category

        vendor = self.get_object()
        categories = (
            Category.objects.filter(products__vendor=vendor, products__is_active=True, is_active=True)
            .annotate(product_count=Count(
                "products", filter=Q(products__vendor=vendor, products__is_active=True), distinct=True,
            ))
            .filter(product_count__gt=0)
            .order_by("-product_count", "name")
            .distinct()[:8]
        )
        data = []
        for c in categories:
            image = None
            if c.image:
                image = request.build_absolute_uri(c.image.url)
            else:
                # The global category has no photo of its own — fall back to
                # one of this vendor's actual product photos in it, so the
                # tile is never an empty circle.
                product = (
                    c.products.filter(vendor=vendor, is_active=True)
                    .exclude(image="").exclude(image__isnull=True)
                    .first()
                )
                if product and product.image:
                    image = request.build_absolute_uri(product.image.url)
            data.append({
                "pkId": str(c.id),
                "name": c.name,
                "slug": c.slug,
                "image": image,
                "product_count": c.product_count,
            })
        return Response(data)

    @action(detail=True, methods=["get"], url_path="categories-tree")
    def categories_tree(self, request, slug=None):
        """The real category TREE for this vendor's own products — unlike
        categories() above (a flat, top-8-by-count showcase for a homepage
        carousel), this keeps parent/child structure so a shop's sidebar
        filter can still drill in (e.g. Parfums -> Parfums Homme), but only
        for branches where this vendor actually has at least one active
        product somewhere underneath. A perfume-only shop never sees an
        unrelated root like "Cheveux" here, even though the global category
        tree has it."""
        from catalog.models import Category

        vendor = self.get_object()

        # Every category with >=1 of this vendor's own active products,
        # anywhere in the tree (leaf or branch) — then walk up via tree_path
        # to also pull in every ancestor, so a leaf match still renders its
        # full path instead of being orphaned under a pruned-away parent.
        matched_ids = set(
            Category.objects.filter(
                products__vendor=vendor, products__is_active=True, is_active=True,
            ).values_list("id", flat=True).distinct()
        )
        if not matched_ids:
            return Response({"children": []})

        ancestor_ids = set()
        for tree_path in Category.objects.filter(id__in=matched_ids).values_list("tree_path", flat=True):
            if tree_path:
                ancestor_ids.update(p for p in tree_path.split("/") if p)

        relevant = (
            Category.objects.filter(id__in=matched_ids | ancestor_ids, is_active=True)
            .annotate(product_count=Count(
                "products", filter=Q(products__vendor=vendor, products__is_active=True), distinct=True,
            ))
            .order_by("level", "name")
        )

        by_id = {str(c.id): c for c in relevant}
        children_map = {}
        roots = []
        for c in relevant:
            node = {
                "pkId": str(c.id),
                "name": c.name,
                "slug": c.slug,
                "description": c.description,
                "image": request.build_absolute_uri(c.image.url) if c.image else None,
                "product_count": c.product_count,
                "children": [],
            }
            children_map[str(c.id)] = node
            parent_id = str(c.parent_id) if c.parent_id else None
            if parent_id and parent_id in by_id:
                children_map[parent_id]["children"].append(node)
            else:
                roots.append(node)

        return Response({"children": roots})


class VendorDeliveryZoneViewSet(viewsets.ModelViewSet):
    """A vendor's own delivery zones — the vendor picks the zone and its fee."""

    serializer_class = VendorDeliveryZoneWriteSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return VendorDeliveryZone.objects.all()
        return VendorDeliveryZone.objects.filter(vendor_id__in=my_vendor_ids(user))

    def _check_vendor_ownership(self, vendor):
        require_vendor_access(
            self.request.user, vendor, VendorPermission.SETTINGS,
            message="Vous n'êtes pas autorisé à modifier cette boutique.",
        )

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
    """A vendor's own storefront hero banners — the cap comes from the plan
    (vendors/plans.py: `banners`; None = unlimited)."""

    serializer_class = VendorBannerWriteSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return VendorBanner.objects.all()
        return VendorBanner.objects.filter(vendor_id__in=my_vendor_ids(user))

    def _check_vendor_ownership(self, vendor):
        require_vendor_access(
            self.request.user, vendor, VendorPermission.STOREFRONT,
            message="Vous n'êtes pas autorisé à modifier cette boutique.",
        )

    def perform_create(self, serializer):
        vendor = get_object_or_404(Vendor, pk=self.request.data.get("vendor"))
        self._check_vendor_ownership(vendor)
        check_limit(vendor, "banners", vendor.banners.count())
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        self._check_vendor_ownership(serializer.instance.vendor)
        serializer.save()

    def perform_destroy(self, instance):
        self._check_vendor_ownership(instance.vendor)
        instance.delete()


class VendorTestimonialViewSet(viewsets.ModelViewSet):
    """A vendor's own storefront testimonials — decorative, vendor-authored
    quotes (no real review system). Cap comes from the plan
    (vendors/plans.py: `testimonials`; None = unlimited)."""

    serializer_class = VendorTestimonialWriteSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return VendorTestimonial.objects.all()
        return VendorTestimonial.objects.filter(vendor_id__in=my_vendor_ids(user))

    def _check_vendor_ownership(self, vendor):
        require_vendor_access(
            self.request.user, vendor, VendorPermission.STOREFRONT,
            message="Vous n'êtes pas autorisé à modifier cette boutique.",
        )

    def perform_create(self, serializer):
        vendor = get_object_or_404(Vendor, pk=self.request.data.get("vendor"))
        self._check_vendor_ownership(vendor)
        check_limit(vendor, "testimonials", vendor.testimonials.count())
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        self._check_vendor_ownership(serializer.instance.vendor)
        serializer.save()

    def perform_destroy(self, instance):
        self._check_vendor_ownership(instance.vendor)
        instance.delete()


class VendorStaffViewSet(viewsets.ModelViewSet):
    """A vendor's team — who can manage the store, and (as of the permissions
    system) exactly what each non-owner member can access. Team management
    itself (inviting, removing others, changing permissions) stays owner-only
    always — never a toggleable permission, to avoid a member granting
    themselves or others more access. Any member may still remove themselves."""

    serializer_class = VendorStaffSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        user = self.request.user
        qs = VendorStaff.objects.select_related("user", "vendor")
        if user.is_staff:
            return qs
        return qs.filter(vendor_id__in=my_vendor_ids(user))

    def get_serializer_class(self):
        if self.action in ("update", "partial_update"):
            return VendorStaffPermissionsSerializer
        return VendorStaffSerializer

    def _check_is_member(self, vendor):
        """Coarse existence check — any member of this vendor (any role) is
        in scope for this viewset at all. Used only for perform_destroy's
        self-removal path; owner-exclusive actions use require_vendor_owner."""
        user = self.request.user
        if user.is_staff or VendorStaff.objects.filter(vendor=vendor, user=user).exists():
            return
        raise PermissionDenied("Vous n'êtes pas autorisé à gérer l'équipe de cette boutique.")

    def perform_update(self, serializer):
        instance = serializer.instance
        require_vendor_owner(
            self.request.user, instance.vendor,
            message="Seul(e) le/la propriétaire peut modifier les permissions d'un membre.",
        )
        # The owner always has full access, so the six permission booleans
        # are meaningless on their own row — but monthly_salary isn't a
        # permission, and a solo vendor (who is always OWNER) still needs to
        # set their own salary from the Salaires tab, so only block the
        # actual permission fields here.
        if instance.role == VendorStaffRole.OWNER:
            permission_fields = set(serializer.validated_data) - {"monthly_salary"}
            if permission_fields:
                raise PermissionDenied("Les permissions du/de la propriétaire ne peuvent pas être modifiées.")
        serializer.save()

    def create(self, request, *args, **kwargs):
        vendor = get_object_or_404(Vendor, pk=request.data.get("vendor"))
        require_vendor_owner(request.user, vendor, message="Seul(e) le/la propriétaire peut ajouter un membre.")

        # Places = employés en plus de la propriétaire.
        check_limit(vendor, "staff_seats", usage(vendor)["staff_seats"]["used"])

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
        # Best-effort: the owner still sees the password on screen (and can
        # share it themselves) regardless of whether this send succeeds — a
        # failed WhatsApp send must never block the invite itself.
        from catalog.services.whatsapp import whatsapp_service
        login_url = "https://zayan-sn.com/connexion-employe"
        logged_text = None
        if temporary_password:
            data["temporary_password"] = temporary_password
            def invite(password):
                return (
                    f"Bonjour {first_name}, vous avez été ajouté(e) à l'équipe de {vendor.name} sur Zayan.\n\n"
                    f"Connectez-vous ici : {login_url}\n"
                    f"Numéro : {phone}\n"
                    f"Mot de passe temporaire : {password}\n\n"
                    f"Changez-le après votre première connexion."
                )
            text = invite(temporary_password)
            # Le journal des envois (lisible dans l'admin) ne garde jamais le
            # mot de passe.
            logged_text = invite("•••••••• (masqué)")
        else:
            # Numéro déjà inscrit sur Zayan : avant, il ne recevait rien.
            data["existing_account"] = True
            text = (
                f"Bonjour {member_user.first_name or first_name}, vous avez été ajouté(e) à l'équipe de "
                f"{vendor.name} sur Zayan.\n\n"
                f"Connectez-vous ici avec votre numéro et votre mot de passe habituel : {login_url}"
            )
        try:
            data["whatsapp_sent"] = whatsapp_service.send_text(phone, text, logged_text=logged_text)
        except Exception:  # noqa: BLE001
            data["whatsapp_sent"] = False
        data["whatsapp_text"] = text
        return Response(data, status=201)

    def perform_destroy(self, instance):
        vendor = instance.vendor
        self._check_is_member(vendor)

        user = self.request.user
        is_self = instance.user_id == user.id
        is_owner = vendor.staff.filter(user=user, role=VendorStaffRole.OWNER).exists()
        if not is_self and not (user.is_staff or is_owner):
            raise PermissionDenied("Seul le propriétaire peut retirer un autre membre.")

        if instance.role == VendorStaffRole.OWNER and vendor.staff.filter(role=VendorStaffRole.OWNER).count() == 1:
            raise ValidationError("Impossible de retirer le dernier propriétaire de la boutique.")

        instance.delete()

    # Échange : quand l'offre compte moins de places que d'employés, la
    # propriétaire choisit qui garde l'accès.
    def _owned_member(self, request):
        member = self.get_object()
        require_vendor_owner(request.user, member.vendor,
                             message="Seul(e) le/la propriétaire peut suspendre ou réactiver un membre.")
        if member.role == VendorStaffRole.OWNER:
            raise ValidationError("La propriétaire ne peut pas être suspendue.")
        return member

    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        member = self._owned_member(request)
        if member.suspended_at is None:
            member.suspended_at = timezone.now()
            member.save(update_fields=["suspended_at", "updated_at"])
        return Response(VendorStaffSerializer(member, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def reactivate(self, request, pk=None):
        member = self._owned_member(request)
        if member.suspended_at is not None:
            check_limit(member.vendor, "staff_seats", used_count(member.vendor, "staff_seats"))
            member.suspended_at = None
            member.save(update_fields=["suspended_at", "updated_at"])
        return Response(VendorStaffSerializer(member, context={"request": request}).data)


@api_view(["GET"])
@permission_classes([AllowAny])
def plans_list(request):
    """Public catalogue of subscription packages for the selection screen."""
    return Response(public_plans())


@api_view(["GET"])
@permission_classes([AllowAny])
def public_marketing_stats(request):
    """A handful of real, non-sensitive aggregate numbers for the public
    marketing site (marchands.zayan-sn.com's stats row) — deliberately just
    counts/rates, never revenue or any one vendor's figures, since this is
    an unauthenticated, cross-origin endpoint anyone can call."""
    from catalog.models import Delivery, DeliveryStatus, Product

    active_vendor_count = Vendor.objects.filter(
        status=VendorStatus.APPROVED, is_active=True,
    ).count()

    active_product_count = Product.objects.filter(
        is_active=True, is_archived=False,
    ).count()

    terminal_deliveries = Delivery.objects.filter(
        status__in=[DeliveryStatus.DELIVERED, DeliveryStatus.FAILED],
    )
    delivered_count = terminal_deliveries.filter(status=DeliveryStatus.DELIVERED).count()
    terminal_count = terminal_deliveries.count()
    # Below a small sample size the rate is too noisy to publish as a trust
    # signal — falls back to None (the frontend keeps its static copy)
    # rather than showing e.g. "100%" off of 2 deliveries.
    delivery_success_rate = (
        round((delivered_count / terminal_count) * 100, 1)
        if terminal_count >= 20 else None
    )

    return Response({
        "active_vendor_count": active_vendor_count,
        "active_product_count": active_product_count,
        "delivery_success_rate": delivery_success_rate,
    })


@api_view(["GET"])
@permission_classes([AllowAny])
def public_vendor_sitemap(request):
    """Boutiques publiques pour le plan du site (sitemap.xml du frontend) :
    seulement leur slug, sans pagination. Le frontend en déduit l'adresse de
    chaque boutique (son sous-domaine, ou /boutiques/{slug} si son slug n'est
    pas un nom DNS valide). Pas de date de modification : celle de la
    boutique ne bouge pas quand ses produits changent, elle tromperait les
    moteurs de recherche."""
    slugs = public_vendors().order_by("name").values_list("slug", flat=True)
    return Response([{"slug": slug} for slug in slugs])


@api_view(["GET"])
@permission_classes([AllowAny])
def public_product_sitemap(request):
    """Fiches produit publiques pour le plan du site (sitemap.xml du
    frontend) : slug du produit, slug de sa boutique et date de dernière
    modification, sans pagination. Avec ?boutique=<slug> : les produits de
    cette boutique seulement (plan du site de son sous-domaine).

    Mêmes règles que les pages elles-mêmes : produit publié et non archivé,
    boutique publique (public_vendors). Un produit sans boutique n'a pas de
    site de boutique où être indexé : il n'y est pas.

    Date de modification : la plus récente entre le produit et ses variantes
    (prix, promotion). Les ventes ne la changent pas : le stock est mis à
    jour sans toucher updated_at (voir catalog/services/inventory.py)."""
    from catalog.models import Product

    products = Product.objects.filter(
        is_active=True, is_archived=False, vendor__in=public_vendors(), slug__isnull=False,
    ).exclude(slug="")
    shop = request.query_params.get("boutique")
    if shop:
        products = products.filter(vendor__slug=shop)
    rows = (
        products.annotate(variants_updated_at=Max("variants__updated_at"))
        .order_by("vendor__slug", "name")
        .values_list("slug", "vendor__slug", "updated_at", "variants_updated_at")
    )
    return Response([
        {"slug": slug, "vendor": vendor, "updated_at": max(d for d in (product_at, variants_at) if d)}
        for slug, vendor, product_at, variants_at in rows
    ])


# --- Premiers pas (spec D2 §4) -----------------------------------------------

def _onboarding_vendor(request, source):
    from django.core.exceptions import ValidationError as ModelValidationError

    try:
        vendor = Vendor.objects.filter(pk=source.get("vendor")).first()
    except (ModelValidationError, ValueError):
        vendor = None
    if vendor is None:
        raise NotFound("Boutique introuvable.")
    if not request.user.is_staff and not vendor.staff.filter(user=request.user).exists():
        raise PermissionDenied("Vous n’avez pas accès à cette boutique.")
    return vendor


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def onboarding(request):
    if request.method == "GET":
        vendor = _onboarding_vendor(request, request.query_params)
        return Response(onboarding_state(vendor, request.user))
    vendor = _onboarding_vendor(request, request.data)
    require_vendor_owner(request.user, vendor, message="Seul(e) le/la propriétaire gère les premiers pas.")
    collapsed = request.data.get("collapsed")
    if not isinstance(collapsed, bool):
        raise ValidationError({"collapsed": "Valeur attendue : vrai ou faux."})
    VendorOnboarding.objects.filter(vendor=vendor).update(collapsed=collapsed)
    return Response(onboarding_state(vendor, request.user))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def onboarding_shared(request):
    vendor = _onboarding_vendor(request, request.data)
    require_vendor_owner(request.user, vendor, message="Seul(e) le/la propriétaire gère les premiers pas.")
    VendorOnboarding.objects.filter(vendor=vendor, shared_at__isnull=True).update(shared_at=timezone.now())
    return Response(onboarding_state(vendor, request.user))

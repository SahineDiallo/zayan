from datetime import timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers

from accounts.validators import senegal_phone_validator

# Import the model directly, not catalog.serializers — catalog/serializers.py
# itself imports VendorPublicSerializer (Product.vendor), so importing back
# from here would be circular. It also means featured products need their
# own lightweight serializer below rather than reusing ProductSerializer,
# which nests a full VendorPublicSerializer and would recurse forever.
from catalog.models import Category, Product

from .models import Vendor, VendorDeliveryZone, VendorOnboarding, VendorBanner, VendorStaff, VendorStaffRole, VendorTestimonial
from .entitlements import check_limit, usage
from .onboarding import SELLS_KEYS, families_for_sells
from .plans import ALL_THEMES, TRIAL_DAYS, TRIAL_PLAN, SubscriptionStatus, VendorPlan, plan_config
from .subdomains import SLUG_MAX_LENGTH, is_valid_shop_subdomain, unique_shop_slug


class VendorDeliveryZoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = VendorDeliveryZone
        fields = ["id", "zone_name", "fee"]


class VendorBannerSerializer(serializers.ModelSerializer):
    """Read-only shape nested into VendorPublicSerializer/VendorSelfSerializer."""

    class Meta:
        model = VendorBanner
        fields = ["id", "image", "position"]


class VendorBannerWriteSerializer(serializers.ModelSerializer):
    """CRUD for a vendor's own storefront banners — `vendor` is write-only
    input, ownership is enforced in the view (mirrors
    VendorDeliveryZoneWriteSerializer's pattern exactly), not by trusting
    this field alone."""

    class Meta:
        model = VendorBanner
        fields = ["id", "vendor", "image", "position"]


class VendorTestimonialSerializer(serializers.ModelSerializer):
    """Read-only shape nested into VendorPublicSerializer/VendorSelfSerializer."""

    class Meta:
        model = VendorTestimonial
        fields = ["id", "author_name", "quote", "rating"]


class VendorTestimonialWriteSerializer(serializers.ModelSerializer):
    """CRUD for a vendor's own testimonials — `vendor` is write-only input,
    ownership is enforced in the view (mirrors VendorBannerWriteSerializer's
    pattern exactly), not by trusting this field alone."""

    class Meta:
        model = VendorTestimonial
        fields = ["id", "vendor", "author_name", "quote", "rating", "position"]


class FeaturedProductMiniSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source="id", read_only=True)
    min_price = serializers.ReadOnlyField()

    class Meta:
        model = Product
        fields = ["pkId", "name", "slug", "image", "min_price"]


class VendorStaffSerializer(serializers.ModelSerializer):
    """Read-only shape for a vendor's team list."""

    user_id = serializers.IntegerField(source="user.id", read_only=True)
    first_name = serializers.CharField(source="user.first_name", read_only=True)
    last_name = serializers.CharField(source="user.last_name", read_only=True)
    phone = serializers.CharField(source="user.phone", read_only=True)

    class Meta:
        model = VendorStaff
        fields = [
            "id", "user_id", "first_name", "last_name", "phone", "role", "created_at",
            "can_manage_products", "can_manage_orders", "can_manage_settings", "can_manage_storefront",
            "can_use_pos", "can_manage_expenses", "monthly_salary", "suspended_at",
        ]
        read_only_fields = ["suspended_at"]


class VendorStaffPermissionsSerializer(serializers.ModelSerializer):
    """Write path for PATCH /vendors/staff/{id}/ — the six permission flags
    plus monthly_salary are writable here, never role/user/vendor (enforced
    by only listing these fields, not by read_only_fields, since there's
    nothing else to exclude)."""

    class Meta:
        model = VendorStaff
        fields = [
            "can_manage_products", "can_manage_orders", "can_manage_settings", "can_manage_storefront",
            "can_use_pos", "can_manage_expenses", "monthly_salary",
        ]


class VendorStaffInviteSerializer(serializers.Serializer):
    """Input for inviting a team member by phone. Not a ModelSerializer —
    the view decides whether this resolves to an existing User or creates a
    new one, so there's no single model instance to build here."""

    phone = serializers.CharField()
    first_name = serializers.CharField(required=False, allow_blank=True, default="")
    last_name = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_phone(self, value):
        senegal_phone_validator(value)
        return value


class VendorDeliveryZoneWriteSerializer(serializers.ModelSerializer):
    """CRUD for a vendor's own delivery zones — `vendor` is write-only input,
    ownership is enforced in the view, not by trusting this field alone."""

    class Meta:
        model = VendorDeliveryZone
        fields = ["id", "vendor", "zone_name", "fee"]


class VendorPublicSerializer(serializers.ModelSerializer):
    """What buyers see: the unified catalog's vendor facet and shop pages."""
    delivery_zones = VendorDeliveryZoneSerializer(many=True, read_only=True)
    featured_products = FeaturedProductMiniSerializer(many=True, read_only=True)
    banners = VendorBannerSerializer(many=True, read_only=True)
    testimonials = VendorTestimonialSerializer(many=True, read_only=True)

    class Meta:
        model = Vendor
        fields = [
            "id", "name", "slug", "logo", "banner", "description",
            "phone", "whatsapp_number", "wave_number", "default_delivery_fee", "delivery_zones",
            "storefront_template", "storefront_headline", "storefront_subheadline",
            "featured_products", "banners", "testimonials",
        ]


class VendorSelfSerializer(serializers.ModelSerializer):
    """What a vendor sees/edits for their own shop."""
    delivery_zones = VendorDeliveryZoneSerializer(many=True, read_only=True)
    featured_products = FeaturedProductMiniSerializer(many=True, read_only=True)
    featured_product_ids = serializers.PrimaryKeyRelatedField(
        source="featured_products", queryset=Product.objects.all(),
        many=True, write_only=True, required=False,
    )
    banners = VendorBannerSerializer(many=True, read_only=True)
    testimonials = VendorTestimonialSerializer(many=True, read_only=True)
    # Familles proposées à l'ajout d'un produit : racines seulement ; [] = toutes.
    product_families = serializers.PrimaryKeyRelatedField(
        many=True, required=False, pk_field=serializers.UUIDField(format="hex_verbose"),
        queryset=Category.objects.filter(parent__isnull=True, is_active=True),
        error_messages={"does_not_exist": "Choisissez des familles de produits, pas des sous-catégories."},
    )
    my_permissions = serializers.SerializerMethodField()
    plan_info = serializers.SerializerMethodField()
    plan_features = serializers.SerializerMethodField()
    plan_limits = serializers.SerializerMethodField()
    plan_usage = serializers.SerializerMethodField()
    commission_owed = serializers.SerializerMethodField()
    trial_days_left = serializers.IntegerField(read_only=True)

    class Meta:
        model = Vendor
        fields = [
            "id", "name", "slug", "logo", "banner", "description",
            "phone", "email", "wave_number", "whatsapp_number",
            "ninea", "rccm", "legal_address", "default_tva_rate",
            "default_delivery_fee", "is_active", "delivery_zones",
            "status", "rejection_reason", "commission_rate", "closed_at",
            "plan", "subscription_status", "plan_billing_period", "trial_ends_at", "trial_days_left",
            "paid_until", "inscription_paid_at",
            "plan_info", "plan_features", "plan_limits", "plan_usage", "commission_owed",
            "storefront_template", "storefront_headline", "storefront_subheadline",
            "featured_products", "featured_product_ids", "banners", "testimonials",
            "product_families", "my_permissions", "created_at", "updated_at",
        ]
        read_only_fields = ["status", "closed_at"]
        read_only_fields = [
            "storefront_template",
            "slug", "status", "rejection_reason", "commission_rate",
            "plan", "subscription_status", "plan_billing_period", "trial_ends_at", "paid_until",
            "inscription_paid_at", "created_at", "updated_at",
        ]

    def get_commission_owed(self, obj):
        """Outstanding POS commission (Diankh Bi). 0 for every other plan."""
        if not obj.commission_rate or obj.commission_rate <= 0:
            return 0
        try:
            from catalog.services import commission
            return int(commission.owed_total(obj))
        except Exception:  # noqa: BLE001
            return 0

    def get_plan_info(self, obj):
        cfg = plan_config(obj.plan)
        return {
            "code": cfg["code"],
            "name": cfg["name"],
            "tagline": cfg["tagline"],
            "accent": cfg["accent"],
            "price_month": cfg["price_month"],
            "price_year": cfg["price_year"],
            "support": cfg["support"],
        }

    def get_plan_usage(self, obj):
        return usage(obj)

    def get_plan_features(self, obj):
        return plan_config(obj.plan)["features"]

    def get_plan_limits(self, obj):
        return plan_config(obj.plan)["limits"]

    def get_my_permissions(self, obj):
        """The requesting user's own access to this vendor — powers frontend
        nav/page gating. None when there's no request context (e.g. the
        admin-only approve/reject actions, which don't need it)."""
        request = self.context.get("request")
        user = getattr(request, "user", None) if request else None
        if not user or not user.is_authenticated:
            return None
        full_access = {
            "is_owner": True, "products": True, "orders": True, "settings": True, "storefront": True, "pos": True,
            "expenses": True,
        }
        if user.is_staff:
            return full_access
        staff = VendorStaff.objects.filter(vendor=obj, user=user, suspended_at__isnull=True).first()
        if not staff:
            return None
        if staff.role == VendorStaffRole.OWNER:
            return full_access
        return {
            "is_owner": False,
            "products": staff.can_manage_products,
            "orders": staff.can_manage_orders,
            "settings": staff.can_manage_settings,
            "storefront": staff.can_manage_storefront,
            "pos": staff.can_use_pos,
            "expenses": staff.can_manage_expenses,
        }

    def validate_featured_product_ids(self, value):
        if self.instance:
            check_limit(self.instance, "featured_products", len(value), adding=0)
        if self.instance:
            foreign = [p for p in value if p.vendor_id != self.instance.id]
            if foreign:
                raise serializers.ValidationError("Vous ne pouvez sélectionner que vos propres produits.")
        return value


class VendorApplicationSerializer(serializers.ModelSerializer):
    """Self-service vendor onboarding — no admin review: the shop goes live
    (APPROVED) the moment it's created, on the TRIAL_PLAN trial (30 days of
    Dalincor). No plan is chosen and nothing is paid at signup: the shop picks
    a plan from /vendeur/abonnement, or moves to the free plan when the trial
    ends (check_subscriptions)."""

    # The onboarding flow makes these mandatory even though the model allows blank.
    wave_number = serializers.CharField(required=True, validators=[senegal_phone_validator])
    whatsapp_number = serializers.CharField(required=True, validators=[senegal_phone_validator])
    # Assistant de création (spec D2 §3) ; facultatifs pour les anciens clients de l'API.
    slug = serializers.CharField(required=False, max_length=SLUG_MAX_LENGTH)
    sells = serializers.ListField(
        child=serializers.ChoiceField(choices=SELLS_KEYS), required=False, allow_empty=False,
        max_length=len(SELLS_KEYS),
    )
    theme = serializers.ChoiceField(choices=ALL_THEMES, required=False, write_only=True)

    class Meta:
        model = Vendor
        fields = [
            "id", "name", "slug", "description", "logo", "banner",
            "phone", "email", "wave_number", "whatsapp_number", "sells", "theme",
        ]

    def validate_slug(self, value):
        if not is_valid_shop_subdomain(value):
            raise serializers.ValidationError(
                "Adresse invalide : lettres minuscules, chiffres et tirets seulement, sans nom réservé."
            )
        return value

    def validate_sells(self, value):
        return [key for key in SELLS_KEYS if key in value]

    def validate_theme(self, value):
        if value not in plan_config(TRIAL_PLAN)["limits"].get("storefront_themes", ALL_THEMES[:1]):
            raise serializers.ValidationError("Ce thème n’est pas inclus dans l’essai.")
        return value

    @staticmethod
    def _slug_taken(slug):
        return serializers.ValidationError(
            {"slug": ["Cette adresse est déjà prise."], "suggestion": unique_shop_slug(slug)}
        )

    def create(self, validated_data):
        now = timezone.now()
        validated_data["status"] = "APPROVED"
        validated_data["approved_at"] = now
        validated_data["plan"] = TRIAL_PLAN
        validated_data["plan_selected_at"] = now
        validated_data["subscription_status"] = SubscriptionStatus.TRIALING
        validated_data["trial_ends_at"] = now + timedelta(days=TRIAL_DAYS)
        validated_data["commission_rate"] = plan_config(TRIAL_PLAN)["commission_rate"]
        from storefront import document as storefront_document

        theme = validated_data.pop("theme", None)
        slug = validated_data.get("slug")
        # Boutique et site naissent ensemble, ou pas du tout (spec D2 §3.3).
        with transaction.atomic():
            if slug and Vendor.objects.filter(slug=slug).exists():
                raise self._slug_taken(slug)
            try:
                with transaction.atomic():
                    vendor = super().create(validated_data)
            except IntegrityError:  # adresse prise entre la vérification et l'enregistrement
                raise self._slug_taken(slug or unique_shop_slug(validated_data["name"]))
            storefront_document.create_starter_site(vendor, theme, validated_data.get("sells"))
            vendor.product_families.set(families_for_sells(validated_data.get("sells")))
            VendorOnboarding.objects.create(vendor=vendor)
        return vendor

from rest_framework import serializers

from accounts.validators import senegal_phone_validator

# Import the model directly, not catalog.serializers — catalog/serializers.py
# itself imports VendorPublicSerializer (Product.vendor), so importing back
# from here would be circular. It also means featured products need their
# own lightweight serializer below rather than reusing ProductSerializer,
# which nests a full VendorPublicSerializer and would recurse forever.
from catalog.models import Product

from .models import Vendor, VendorDeliveryZone, VendorBanner, VendorStaff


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
        fields = ["id", "user_id", "first_name", "last_name", "phone", "role", "created_at"]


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

    class Meta:
        model = Vendor
        fields = [
            "id", "name", "slug", "logo", "banner", "description",
            "phone", "whatsapp_number", "wave_number", "default_delivery_fee", "delivery_zones",
            "storefront_template", "storefront_headline", "storefront_subheadline",
            "featured_products", "banners",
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

    class Meta:
        model = Vendor
        fields = [
            "id", "name", "slug", "logo", "banner", "description",
            "phone", "email", "wave_number", "whatsapp_number",
            "default_delivery_fee", "is_active", "delivery_zones",
            "status", "rejection_reason", "commission_rate",
            "storefront_template", "storefront_headline", "storefront_subheadline",
            "featured_products", "featured_product_ids", "banners",
            "created_at", "updated_at",
        ]
        read_only_fields = ["slug", "status", "rejection_reason", "commission_rate", "created_at", "updated_at"]

    def validate_featured_product_ids(self, value):
        if len(value) > 6:
            raise serializers.ValidationError("Vous ne pouvez mettre en avant que 6 produits maximum.")
        if self.instance:
            foreign = [p for p in value if p.vendor_id != self.instance.id]
            if foreign:
                raise serializers.ValidationError("Vous ne pouvez sélectionner que vos propres produits.")
        return value


class VendorApplicationSerializer(serializers.ModelSerializer):
    """Self-service vendor signup — always starts PENDING, awaiting admin approval."""

    class Meta:
        model = Vendor
        fields = ["id", "name", "description", "phone", "email", "wave_number", "whatsapp_number"]

    def create(self, validated_data):
        validated_data["status"] = "PENDING"
        return super().create(validated_data)

from rest_framework import serializers

from .models import Vendor, VendorDeliveryZone


class VendorDeliveryZoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = VendorDeliveryZone
        fields = ["id", "zone_name", "fee"]


class VendorDeliveryZoneWriteSerializer(serializers.ModelSerializer):
    """CRUD for a vendor's own delivery zones — `vendor` is write-only input,
    ownership is enforced in the view, not by trusting this field alone."""

    class Meta:
        model = VendorDeliveryZone
        fields = ["id", "vendor", "zone_name", "fee"]


class VendorPublicSerializer(serializers.ModelSerializer):
    """What buyers see: the unified catalog's vendor facet and shop pages."""
    delivery_zones = VendorDeliveryZoneSerializer(many=True, read_only=True)

    class Meta:
        model = Vendor
        fields = [
            "id", "name", "slug", "logo", "banner", "description",
            "wave_number", "default_delivery_fee", "delivery_zones",
        ]


class VendorSelfSerializer(serializers.ModelSerializer):
    """What a vendor sees/edits for their own shop."""
    delivery_zones = VendorDeliveryZoneSerializer(many=True, read_only=True)

    class Meta:
        model = Vendor
        fields = [
            "id", "name", "slug", "logo", "banner", "description",
            "phone", "email", "wave_number", "whatsapp_number",
            "default_delivery_fee", "is_active", "delivery_zones",
            "status", "rejection_reason", "commission_rate",
            "created_at", "updated_at",
        ]
        read_only_fields = ["slug", "status", "rejection_reason", "commission_rate", "created_at", "updated_at"]


class VendorApplicationSerializer(serializers.ModelSerializer):
    """Self-service vendor signup — always starts PENDING, awaiting admin approval."""

    class Meta:
        model = Vendor
        fields = ["id", "name", "description", "phone", "email", "wave_number", "whatsapp_number"]

    def create(self, validated_data):
        validated_data["status"] = "PENDING"
        return super().create(validated_data)

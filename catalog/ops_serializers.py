"""Serializers for the delivery / refund / dispute operations surface
(staff console + buyer & vendor self-service). Kept out of the large
serializers.py to reduce merge churn."""

from decimal import Decimal

from rest_framework import serializers

from .models import (
    Claim, Delivery, Driver, Order, Refund, VendorQuartierDefault, VendorSettlement,
)


class DriverSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source="id", read_only=True)
    vendor_id = serializers.UUIDField(source="vendor.id", read_only=True)
    vendor_name = serializers.CharField(source="vendor.name", read_only=True)
    vehicle_type_display = serializers.CharField(source="get_vehicle_type_display", read_only=True)
    pay_mode_display = serializers.CharField(source="get_pay_mode_display", read_only=True)
    active_deliveries = serializers.SerializerMethodField()
    has_access = serializers.SerializerMethodField()

    class Meta:
        model = Driver
        fields = [
            "pkId", "vendor_id", "vendor_name", "name", "full_name", "phone",
            "vehicle_type", "vehicle_type_display", "is_active", "notes",
            "active_deliveries", "has_access", "pay_mode", "pay_mode_display", "pay_rate", "created_at",
        ]

    def get_active_deliveries(self, obj):
        return obj.deliveries.exclude(status__in=["DELIVERED", "FAILED", "CANCELLED"]).count()

    def get_has_access(self, obj):
        return obj.user_id is not None


class OrderMiniSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source="id", read_only=True)
    vendor_names = serializers.SerializerMethodField()
    item_count = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            "pkId", "order_number", "customer_name", "customer_phone",
            "shipping_address", "shipping_city", "shipping_quartier",
            "status", "payment_status", "payment_method",
            "subtotal", "shipping_cost", "shipping_cost_tbd", "total",
            "vendor_names", "item_count", "created_at", "paid_at",
        ]

    def get_vendor_names(self, obj):
        seen = []
        for it in obj.items.all():
            v = getattr(it.product, "vendor", None)
            if v and v.name not in seen:
                seen.append(v.name)
        return seen

    def get_item_count(self, obj):
        return obj.items.exclude(status="CANCELLED").count()


class DeliverySerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source="id", read_only=True)
    order = OrderMiniSerializer(read_only=True)
    driver = DriverSerializer(read_only=True)
    vendor_id = serializers.UUIDField(source="vendor.id", read_only=True)
    vendor_name = serializers.CharField(source="vendor.name", read_only=True)
    proof_photo = serializers.SerializerMethodField()
    vendor_item_count = serializers.SerializerMethodField()
    vendor_total = serializers.SerializerMethodField()
    vendor_items = serializers.SerializerMethodField()

    class Meta:
        model = Delivery
        fields = [
            "pkId", "order", "driver", "vendor_id", "vendor_name", "status", "quartier",
            "assigned_at", "preparing_at", "picked_up_at", "out_at", "delivered_at", "failed_at",
            "recipient_name", "proof_photo", "delivery_note", "failure_reason",
            "cod_amount", "cod_collected",
            "vendor_item_count", "vendor_total", "vendor_items", "created_at", "updated_at",
        ]

    def _vendor_items(self, obj):
        return [
            i for i in obj.order.items.all()
            if getattr(i.product, "vendor_id", None) == obj.vendor_id and i.status != "CANCELLED"
        ]

    def get_vendor_item_count(self, obj):
        return sum(i.quantity for i in self._vendor_items(obj))

    def get_vendor_total(self, obj):
        return str(sum((Decimal(str(i.line_total)) for i in self._vendor_items(obj)), Decimal("0")))

    def get_vendor_items(self, obj):
        return [
            {
                "name": i.product_name,
                "variant": i.variant_details,
                "quantity": i.quantity,
                "unit_price": str(i.unit_price),
                "line_total": str(i.line_total),
            }
            for i in self._vendor_items(obj)
        ]

    def get_proof_photo(self, obj):
        if not obj.proof_photo:
            return None
        request = self.context.get("request")
        url = obj.proof_photo.url
        return request.build_absolute_uri(url) if request else url


class QuartierDefaultSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source="id", read_only=True)
    driver_name = serializers.CharField(source="driver.name", read_only=True)
    driver_vehicle = serializers.CharField(source="driver.get_vehicle_type_display", read_only=True)

    class Meta:
        model = VendorQuartierDefault
        fields = ["pkId", "quartier", "driver", "driver_name", "driver_vehicle", "created_at"]
        extra_kwargs = {"driver": {"write_only": True}}


class RefundSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source="id", read_only=True)

    class Meta:
        model = Refund
        fields = ["pkId", "amount", "reason", "status", "channel",
                  "wave_refund_id", "error", "created_at"]


class SettlementMiniSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source="id", read_only=True)
    vendor_name = serializers.CharField(source="vendor.name", read_only=True)

    class Meta:
        model = VendorSettlement
        fields = ["pkId", "vendor_name", "gross_amount", "net_amount", "status",
                  "wave_payout_id", "error_code", "error_message", "paid_at"]


class ClaimSerializer(serializers.ModelSerializer):
    pkId = serializers.UUIDField(source="id", read_only=True)
    order = OrderMiniSerializer(read_only=True)
    reason_display = serializers.CharField(source="get_reason_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    role_display = serializers.CharField(source="get_opened_by_role_display", read_only=True)
    refunds = RefundSerializer(source="order.refunds", many=True, read_only=True)
    settlements = SettlementMiniSerializer(source="order.settlements", many=True, read_only=True)

    class Meta:
        model = Claim
        fields = [
            "pkId", "order", "opened_by_role", "role_display", "contact_phone",
            "reason", "reason_display", "detail", "status", "status_display",
            "resolution_note", "resolved_at", "refunds", "settlements", "created_at",
        ]

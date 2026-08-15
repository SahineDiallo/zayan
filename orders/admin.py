from django.contrib import admin
from django.db.models import Sum
from django.utils.timezone import now

from .models import Order, OrderItem


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    can_delete = False

    fields = (
        "product_name",
        "sku",
        "variant_label_display",
        "price",
        "quantity",
        "subtotal_display",
    )

    readonly_fields = fields

    def subtotal_display(self, obj):
        return obj.subtotal()

    subtotal_display.short_description = "Total ligne (FCFA)"

    def variant_label_display(self, obj):
        return obj.variant_label()

    variant_label_display.short_description = "Variante"


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):

    change_list_template = "admin/orders/order/change_list.html"

    list_display = (
        "order_number",
        "full_name",
        "phone",
        "total",
        "payment_status",
        "payment_method",
        "created_at",
    )

    list_filter = ("payment_status", "payment_method", "created_at")
    search_fields = ("order_number", "full_name", "phone")

    inlines = [OrderItemInline]

    # 🔒 BLOQUER MODIFICATION SI PAYDUNYA PAYÉ
    def has_change_permission(self, request, obj=None):
        if obj and obj.payment_method == "paydunya" and obj.payment_status == "paid":
            return False
        return super().has_change_permission(request, obj)

    def changelist_view(self, request, extra_context=None):

        response = super().changelist_view(request, extra_context)

        try:
            qs = response.context_data["cl"].queryset

            today = now().date()
            month_start = today.replace(day=1)

            stats = {
                "total_sales": qs.filter(payment_status="paid").aggregate(
                    Sum("total")
                )["total__sum"] or 0,

                "total_orders": qs.count(),

                "pending_orders": qs.filter(payment_status="pending").count(),

                "paid_orders": qs.filter(payment_status="paid").count(),

                "today_sales": qs.filter(
                    created_at__date=today,
                    payment_status="paid"
                ).aggregate(Sum("total"))["total__sum"] or 0,

                "month_sales": qs.filter(
                    created_at__date__gte=month_start,
                    payment_status="paid"
                ).aggregate(Sum("total"))["total__sum"] or 0,
            }

            stats["average_cart"] = (
                stats["total_sales"] / stats["paid_orders"]
                if stats["paid_orders"] else 0
            )

            response.context_data["dashboard"] = stats

        except:
            pass

        return response


@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):

    list_display = (
        "order",
        "product_name",
        "sku",
        "variant_label_display",
        "price",
        "quantity",
        "subtotal_display",
    )

    def subtotal_display(self, obj):
        return obj.subtotal()

    def variant_label_display(self, obj):
        return obj.variant_label()

    subtotal_display.short_description = "Total ligne (FCFA)"
    variant_label_display.short_description = "Variante"

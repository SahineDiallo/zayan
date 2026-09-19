from django.contrib import admin
from django.contrib.admin import display
from django.utils import timezone
from django.utils.html import format_html

from .models import Vendor, VendorStaff, VendorDeliveryZone, VendorBanner, VendorTestimonial, SubscriptionPayment


class VendorStaffInline(admin.TabularInline):
    model = VendorStaff
    extra = 0


class VendorDeliveryZoneInline(admin.TabularInline):
    model = VendorDeliveryZone
    extra = 0


class VendorBannerInline(admin.TabularInline):
    model = VendorBanner
    extra = 0


class VendorTestimonialInline(admin.TabularInline):
    model = VendorTestimonial
    extra = 0


@admin.register(Vendor)
class VendorAdmin(admin.ModelAdmin):
    list_display = ["name", "status_badge", "plan", "subscription_status", "paid_until", "phone", "wave_number", "is_active", "created_at"]
    list_filter = ["status", "plan", "subscription_status", "is_active"]
    search_fields = ["name", "slug", "phone", "email"]
    readonly_fields = ["approved_at", "approved_by", "plan_selected_at", "created_at", "updated_at"]
    inlines = [VendorStaffInline, VendorDeliveryZoneInline, VendorBannerInline, VendorTestimonialInline]
    actions = ["approve_vendors", "reject_vendors", "suspend_vendors"]
    prepopulated_fields = {"slug": ("name",)}
    filter_horizontal = ["featured_products"]

    @display(description="Statut")
    def status_badge(self, obj):
        colors = {
            "PENDING": "#f39c12",
            "APPROVED": "#27ae60",
            "REJECTED": "#e74c3c",
            "SUSPENDED": "#95a5a6",
        }
        icons = {"PENDING": "⏳", "APPROVED": "✅", "REJECTED": "❌", "SUSPENDED": "⛔"}
        return format_html(
            '<span style="background-color: {}; color: white; padding: 4px 8px; '
            'border-radius: 12px; font-size: 0.8rem; font-weight: 600;">{} {}</span>',
            colors.get(obj.status, "#95a5a6"),
            icons.get(obj.status, "•"),
            obj.get_status_display(),
        )

    @admin.action(description="✅ Approuver les vendeurs sélectionnés")
    def approve_vendors(self, request, queryset):
        updated = queryset.update(status="APPROVED", approved_at=timezone.now(), approved_by=request.user)
        self.message_user(request, f"{updated} vendeur(s) approuvé(s).")

    @admin.action(description="❌ Rejeter les vendeurs sélectionnés")
    def reject_vendors(self, request, queryset):
        updated = queryset.update(status="REJECTED")
        self.message_user(request, f"{updated} vendeur(s) rejeté(s).")

    @admin.action(description="⛔ Suspendre les vendeurs sélectionnés")
    def suspend_vendors(self, request, queryset):
        updated = queryset.update(status="SUSPENDED")
        self.message_user(request, f"{updated} vendeur(s) suspendu(s).")


@admin.register(VendorStaff)
class VendorStaffAdmin(admin.ModelAdmin):
    list_display = ["vendor", "user", "role"]
    list_filter = ["role"]
    search_fields = ["vendor__name", "user__username", "user__email"]


@admin.register(VendorDeliveryZone)
class VendorDeliveryZoneAdmin(admin.ModelAdmin):
    list_display = ["vendor", "zone_name", "fee"]
    search_fields = ["vendor__name", "zone_name"]


@admin.register(SubscriptionPayment)
class SubscriptionPaymentAdmin(admin.ModelAdmin):
    list_display = ["vendor", "plan", "billing_period", "amount", "status", "is_renewal",
                    "period_end", "paid_at", "created_at"]
    list_filter = ["status", "plan", "billing_period", "is_renewal"]
    search_fields = ["vendor__name", "wave_checkout_session_id", "wave_transaction_id"]
    readonly_fields = ["wave_checkout_session_id", "wave_launch_url", "wave_transaction_id",
                       "wave_checkout_expires_at", "period_start", "period_end", "paid_at",
                       "created_at", "updated_at"]

    def has_add_permission(self, request):
        return False

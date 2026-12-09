from django.contrib import admin
from django.urls import reverse
from django.utils.html import format_html
from django.contrib.admin import display, SimpleListFilter
from django.db.models import Count
from django.utils import timezone

from .models import (
    Category,
    Product,
    ProductVariant,
    Fournisseur,
    GammeDeProduit,
    Cart,
    Order, OrderItem,
    Unit, ProductAttribute, ProductAttributeValue, ProductImage,
    WaveWebhookEvent, VendorSettlement, WhatsAppInboundEvent, WhatsAppConversation, WhatsAppOutboundMessage,
    OrderStatus, PaymentStatus,
    Driver, Delivery, DeliveryStatus, Refund, Claim, VendorQuartierDefault,
    CommissionEntry, CommissionPayment,
    Expense,
)
from .services import settlement as settlement_service
from .services import delivery as delivery_service
from .services import refund as refund_service


@admin.register(Unit)
class UnitAdmin(admin.ModelAdmin):
    list_display = ("name", "abbreviation")
    search_fields = ("name", "abbreviation")


class ProductAttributeValueInline(admin.TabularInline):
    model = ProductAttributeValue
    extra = 1


@admin.register(ProductAttribute)
class ProductAttributeAdmin(admin.ModelAdmin):
    list_display = ("name",)
    search_fields = ("name",)
    inlines = [ProductAttributeValueInline]


@admin.register(ProductImage)
class ProductImageAdmin(admin.ModelAdmin):
    list_display = ("product", "position")
    search_fields = ("product__name",)

# -------------------------------------------------------------------
# SAFE ADMIN LINK HELPER
# -------------------------------------------------------------------
def admin_link(url_name, obj_id, label):
    if not obj_id:
        return "—"
    try:
        url = reverse(url_name, args=[str(obj_id)])
        return format_html('<a href="{}">{}</a>', url, label)
    except Exception:
        return "—"


def admin_changelist_link(model, filters=None, label=None):
    """Helper to create admin changelist links with filters."""
    try:
        opts = model._meta
        url = reverse(f"admin:{opts.app_label}_{opts.model_name}_changelist")
        if filters:
            filter_params = "&".join([f"{k}={v}" for k, v in filters.items()])
            url = f"{url}?{filter_params}"
        return format_html('<a href="{}">{}</a>', url, label or f"View {opts.verbose_name_plural}")
    except Exception:
        return "—"


# -------------------------------------------------------------------
# CUSTOM FILTERS FOR STANDARD DJANGO ADMIN
# -------------------------------------------------------------------
class LowStockFilter(SimpleListFilter):
    title = 'Stock Status'
    parameter_name = 'stock_status'

    def lookups(self, request, model_admin):
        return (
            ('low', 'Low Stock (< 10)'),
            ('medium', 'Medium Stock (10-50)'),
            ('high', 'High Stock (> 50)'),
            ('out', 'Out of Stock (0)'),
        )

    def queryset(self, request, queryset):
        if self.value() == 'low':
            return queryset.filter(stock__lt=10, stock__gt=0)
        elif self.value() == 'medium':
            return queryset.filter(stock__range=(10, 50))
        elif self.value() == 'high':
            return queryset.filter(stock__gt=50)
        elif self.value() == 'out':
            return queryset.filter(stock=0)
        return queryset


class OnPromotionFilter(SimpleListFilter):
    title = 'Promotion Status'
    parameter_name = 'promotion'

    def lookups(self, request, model_admin):
        return (
            ('yes', 'On Promotion'),
            ('no', 'Not on Promotion'),
        )

    def queryset(self, request, queryset):
        if self.value() == 'yes':
            return queryset.filter(promo_price__isnull=False)
        elif self.value() == 'no':
            return queryset.filter(promo_price__isnull=True)
        return queryset


class HasVariantsFilter(SimpleListFilter):
    title = 'Has Variants'
    parameter_name = 'has_variants'

    def lookups(self, request, model_admin):
        return (
            ('yes', 'Has Variants'),
            ('no', 'No Variants (Simple Product)'),
        )

    def queryset(self, request, queryset):
        if self.value() == 'yes':
            return queryset.annotate(variant_count=Count('variants')).filter(variant_count__gt=1)
        elif self.value() == 'no':
            return queryset.annotate(variant_count=Count('variants')).filter(variant_count=1)
        return queryset


class CategoryLevelFilter(SimpleListFilter):
    title = 'Category Level'
    parameter_name = 'level'

    def lookups(self, request, model_admin):
        return (
            ('1', 'Level 1 (Root)'),
            ('2', 'Level 2'),
            ('3', 'Level 3 (Leaf)'),
        )

    def queryset(self, request, queryset):
        if self.value() == '1':
            return queryset.filter(parent__isnull=True)
        elif self.value() == '2':
            return queryset.filter(parent__isnull=False, parent__parent__isnull=True)
        elif self.value() == '3':
            return queryset.filter(children__isnull=True)
        return queryset


# -------------------------------------------------------------------
# CATEGORY ADMIN
# -------------------------------------------------------------------
@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "parent_display", "product_count", "is_active")
    list_display_links = ("name",)
    search_fields = ("name", "description")
    list_filter = ("is_active", CategoryLevelFilter, "parent")
    actions = ["activate_categories", "deactivate_categories"]

    @display(description="Parent")
    def parent_display(self, obj):
        if obj.parent:
            return admin_link(
                "admin:catalog_category_change",
                obj.parent_id,
                f"← {obj.parent.name}"
            )
        return "—"

    @display(description="Products")
    def product_count(self, obj):
        count = obj.products.count()
        return admin_changelist_link(
            Product,
            filters={"category__id__exact": str(obj.id)},
            label=f"{count} products"
        )

    @admin.action(description="Activate selected categories")
    def activate_categories(self, request, queryset):
        updated = queryset.update(is_active=True)
        self.message_user(request, f"{updated} categories activated.")

    @admin.action(description="Deactivate selected categories")
    def deactivate_categories(self, request, queryset):
        updated = queryset.update(is_active=False)
        self.message_user(request, f"{updated} categories deactivated.")


# -------------------------------------------------------------------
# FOURNISSEUR ADMIN
# -------------------------------------------------------------------
@admin.register(Fournisseur)
class FournisseurAdmin(admin.ModelAdmin):
    list_display = ("name", "country", "product_count", "is_active")
    list_display_links = ("name",)
    search_fields = ("name", "email", "phone", "address")
    list_filter = ("is_active", "country")
    list_per_page = 50

    @display(description="Products")
    def product_count(self, obj):
        count = obj.products.count()
        return admin_changelist_link(
            Product,
            filters={"fournisseur__id__exact": str(obj.id)},
            label=f"{count} products"
        )


# -------------------------------------------------------------------
# PRODUCT ADMIN
# -------------------------------------------------------------------
@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "category_display",
        "fournisseur_display",
        "variant_count",
        "product_type",
        "is_active",
    )
    list_display_links = ("name",)
    search_fields = ("name", "description", "slug")
    list_filter = (
        "is_active",
        "product_type",
        HasVariantsFilter,
        "category",
        "fournisseur",
    )
    list_select_related = ("category", "fournisseur")
    list_per_page = 50
    save_on_top = True

    @display(description="Category")
    def category_display(self, obj):
        return admin_link(
            "admin:catalog_category_change",
            obj.category_id,
            obj.category.name if obj.category else "—",
        )

    @display(description="Fournisseur")
    def fournisseur_display(self, obj):
        return admin_link(
            "admin:catalog_fournisseur_change",
            obj.fournisseur_id,
            obj.fournisseur.name if obj.fournisseur else "—",
        )

    @display(description="Variants")
    def variant_count(self, obj):
        count = obj.variants.count()
        if count > 0:
            return admin_changelist_link(
                ProductVariant,
                filters={"product__id__exact": str(obj.id)},
                label=f"{count} variants"
            )
        return "—"


# -------------------------------------------------------------------
# PRODUCT VARIANT ADMIN
# -------------------------------------------------------------------
@admin.register(ProductVariant)
class ProductVariantAdmin(admin.ModelAdmin):
    list_display = (
        "sku",
        "variant_name",
        "product_display",
        "price_display",
        "promo_price_display",
        "stock_display",
        "on_promotion",
        "is_active",
    )
    list_display_links = ("sku", "variant_name")
    search_fields = ("sku", "product__name")
    list_filter = (
        "is_active",
        OnPromotionFilter,
        LowStockFilter,
        "product__category",
    )
    list_select_related = ("product", "product__category")
    list_per_page = 50
    ordering = ("-created_at",)

    # -------------------------
    # DISPLAY HELPERS
    # -------------------------

    @display(description="Variant")
    def variant_name(self, obj):
        return obj.product.name

    @display(description="Product")
    def product_display(self, obj):
        return admin_link(
            "admin:catalog_product_change",
            obj.product_id,
            obj.product.name[:50] + "..." if len(obj.product.name) > 50 else obj.product.name,
        )

    @display(description="Price", ordering="price")
    def price_display(self, obj):
        return f"{obj.price:,.0f} CFA"

    @display(description="Promo Price", ordering="promo_price")
    def promo_price_display(self, obj):
        if obj.promo_price:
            return format_html(
                '<span style="color:#dc3545;font-weight:bold;">{:,.0f} CFA</span>',
                obj.promo_price
            )
        return "—"

    @display(description="Stock", ordering="stock")
    def stock_display(self, obj):
        if obj.stock == 0:
            return format_html('<span style="color:#dc3545;">0</span>')
        if obj.stock < 10:
            return format_html('<span style="color:#ffc107;">{}</span>', obj.stock)
        return obj.stock

    @display(description="On Promotion", boolean=True)
    def on_promotion(self, obj):
        return obj.promo_price is not None


# -------------------------------------------------------------------
# GAMME DE PRODUIT (BUNDLES)
# -------------------------------------------------------------------
@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ("label", "vendor", "category", "amount", "date", "recurrence", "is_active")
    list_display_links = ("label",)
    search_fields = ("label", "vendor__name", "notes")
    list_filter = ("category", "recurrence", "is_active", "vendor")
    date_hierarchy = "date"


@admin.register(GammeDeProduit)
class GammeDeProduitAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "vendor",
        "variant_count",
        "price_display",
        "promo_price",
        "show_on_boutique",
        "is_active",
    )
    list_display_links = ("name",)
    search_fields = ("name", "description", "vendor__name")
    list_filter = (
        "is_active",
        "show_on_boutique",
        "vendor",
        "fournisseur",
    )
    filter_horizontal = ("variants", "products")
    list_per_page = 50

    @display(description="Fournisseur")
    def fournisseur_display(self, obj):
        return admin_link(
            "admin:catalog_fournisseur_change",
            obj.fournisseur_id,
            obj.fournisseur.name if obj.fournisseur else "—",
        )

    @display(description="Variants")
    def variant_count(self, obj):
        count = obj.variants.count()
        if count > 0:
            return admin_changelist_link(
                ProductVariant,
                filters={"gammes__id__exact": str(obj.id)},
                label=f"{count} variants"
            )
        return "—"

    @display(description="Price")
    def price_display(self, obj):
        return f"{obj.price:,.0f} CFA"
    
# admin.py

@admin.register(Cart)
class CartAdmin(admin.ModelAdmin):
    list_display = ['id', 'user', 'session_key', 'total_items', 'subtotal', 'created_at']
    list_filter = ['created_at']
    search_fields = ['user__email', 'session_key']

class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ['line_total']

# admin.py (continued)

@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = [
        'order_number', 
        'customer_name_display', 
        'customer_phone',
        'status_badge', 
        'payment_status_badge',
        'total_display',
        'items_count',
        'created_at_display'
    ]
    list_display_links = ('order_number', 'customer_name_display')
    list_filter = [
        'status', 
        'payment_status', 
        'payment_method',
        'created_at',
        'shipping_region'
    ]
    search_fields = [
        'order_number', 
        'customer_name', 
        'customer_email', 
        'customer_phone',
        'shipping_address'
    ]
    readonly_fields = [
        'order_number', 'subtotal', 'total', 
        'created_at', 'updated_at', 'paid_at', 
        'shipped_at', 'delivered_at'
    ]
    inlines = [OrderItemInline]
    list_per_page = 25
    date_hierarchy = 'created_at'
    actions = ['mark_as_paid', 'mark_as_shipped', 'mark_as_delivered', 'mark_as_cancelled', 'settle_vendors']
    
    fieldsets = (
        ('🔢 INFORMATIONS DE COMMANDE', {
            'fields': ('order_number', 'user', 'status', 'payment_status', 'payment_method'),
            'classes': ('wide',)
        }),
        ('👤 INFORMATIONS CLIENT', {
            'fields': ('customer_name', 'customer_email', 'customer_phone'),
            'classes': ('wide',)
        }),
        ('📍 ADRESSE DE LIVRAISON', {
            'fields': ('shipping_address', ('shipping_city', 'shipping_region'), 'shipping_postal_code'),
            'classes': ('wide',)
        }),
        ('💰 TARIFICATION', {
            'fields': (('subtotal', 'shipping_cost'), ('tax', 'discount'), 'total'),
            'classes': ('wide',)
        }),
        ('📝 INFORMATIONS SUPPLÉMENTAIRES', {
            'fields': ('notes', 'tracking_number'),
            'classes': ('wide',)
        }),
        ('📅 DATES', {
            'fields': (('created_at', 'updated_at'), ('paid_at', 'shipped_at', 'delivered_at')),
            'classes': ('wide',)
        }),
    )

    # ------------------------- DISPLAY METHODS -------------------------

    @display(description='Client', ordering='customer_name')
    def customer_name_display(self, obj):
        """Display customer name with email tooltip"""
        if obj.customer_email:
            return format_html(
                '<span title="{}">{}</span>',
                obj.customer_email,
                obj.customer_name
            )
        return obj.customer_name

    @display(description='Statut')
    def status_badge(self, obj):
        """Display status as colored badge"""
        colors = {
            'pending': ('warning', '#f39c12'),  # Orange
            'confirmed': ('info', '#3498db'),    # Blue
            'processing': ('info', '#9b59b6'),   # Purple
            'shipped': ('primary', '#27ae60'),    # Green
            'delivered': ('success', '#2ecc71'),  # Light Green
            'cancelled': ('error', '#e74c3c'),    # Red
            'refunded': ('error', '#c0392b'),     # Dark Red
        }
        color = colors.get(obj.status, ('default', '#95a5a6'))  # Gray default
        
        icons = {
            'pending': '⏳',
            'confirmed': '✅',
            'processing': '⚙️',
            'shipped': '🚚',
            'delivered': '📦',
            'cancelled': '❌',
            'refunded': '💰',
        }
        
        return format_html(
            '<span style="background-color: {}; color: white; padding: 4px 8px; '
            'border-radius: 12px; font-size: 0.8rem; font-weight: 600; '
            'display: inline-block;">{} {}</span>',
            color[1],
            icons.get(obj.status, '•'),
            obj.get_status_display()
        )

    @display(description='Paiement')
    def payment_status_badge(self, obj):
        """Display payment status as colored badge"""
        colors = {
            'pending': ('warning', '#f39c12'),  # Orange
            'paid': ('success', '#27ae60'),      # Green
            'failed': ('error', '#e74c3c'),      # Red
            'refunded': ('error', '#c0392b'),    # Dark Red
        }
        color = colors.get(obj.payment_status, ('default', '#95a5a6'))
        
        icons = {
            'pending': '⏳',
            'paid': '💳',
            'failed': '❌',
            'refunded': '↩️',
        }
        
        return format_html(
            '<span style="background-color: {}; color: white; padding: 4px 8px; '
            'border-radius: 12px; font-size: 0.8rem; font-weight: 600;">{} {}</span>',
            color[1],
            icons.get(obj.payment_status, '•'),
            obj.get_payment_status_display()
        )

    @display(description='Total', ordering='total')
    def total_display(self, obj):
        """Display total with CFA formatting - FIXED"""
        # Convert to float first, then format
        total_value = float(obj.total)
        return format_html(
            '<span style="font-weight: 600; color: #2c3e50;">{:,} CFA</span>',
            total_value
        )

    @display(description='Articles')
    def items_count(self, obj):
        """Display number of items with link to filter"""
        count = obj.items.count()
        if count > 0:
            url = reverse('admin:catalog_orderitem_changelist') + f'?order__id__exact={obj.id}'
            return format_html(
                '<a href="{}">{} article{}</a>',
                url,
                count,
                's' if count > 1 else ''
            )
        return "0 article"

    @display(description='Créé le', ordering='created_at')
    def created_at_display(self, obj):
        """Display created date with time"""
        return format_html(
            '<span title="{}">{}</span>',
            obj.created_at.strftime('%Y-%m-%d %H:%M:%S'),
            obj.created_at.strftime('%d/%m/%Y %H:%M')
        )

    # ------------------------- ACTIONS -------------------------

    @admin.action(description='✅ Marquer comme payé')
    def mark_as_paid(self, request, queryset):
        from django.utils import timezone
        updated = queryset.update(
            payment_status=PaymentStatus.PAID,
            paid_at=timezone.now()
        )
        self.message_user(request, f"{updated} commande(s) marquée(s) comme payée(s).")

    @admin.action(description='🚚 Marquer comme expédié')
    def mark_as_shipped(self, request, queryset):
        from django.utils import timezone
        updated = queryset.update(
            status=OrderStatus.SHIPPED,
            shipped_at=timezone.now()
        )
        self.message_user(request, f"{updated} commande(s) marquée(s) comme expédiée(s).")

    @admin.action(description='📦 Marquer comme livré')
    def mark_as_delivered(self, request, queryset):
        from django.utils import timezone
        updated = queryset.update(
            status=OrderStatus.DELIVERED,
            delivered_at=timezone.now()
        )
        self.message_user(request, f"{updated} commande(s) marquée(s) comme livrée(s).")

    @admin.action(description='❌ Annuler les commandes')
    def mark_as_cancelled(self, request, queryset):
        # Routed through the real cancel service (not a bare status update) so
        # stock is actually restored, the delivery is closed out, and an
        # already-delivered/settled order is refused rather than silently
        # corrupted.
        cancelled = 0
        skipped = []
        for order in queryset.exclude(status=OrderStatus.CANCELLED):
            try:
                refund_service.cancel_order(
                    order.order_number, reason="Annulée depuis l'admin", actor_role="STAFF", actor=request.user,
                )
                cancelled += 1
            except refund_service.CancelBlocked as e:
                skipped.append(f"{order.order_number}: {e}")
            except refund_service.RefundError as e:
                skipped.append(f"{order.order_number}: {e}")
        self.message_user(request, f"{cancelled} commande(s) annulée(s).")
        if skipped:
            self.message_user(request, "Non annulées — " + " · ".join(skipped), level='warning')

    @admin.action(description='💰 Régler les vendeurs (payout Wave)')
    def settle_vendors(self, request, queryset):
        ok = fail = 0
        for order in queryset:
            try:
                rows = settlement_service.settle_order(order.order_number, require_delivered=False)
                ok += sum(1 for r in rows if r.status == 'PAID')
                fail += sum(1 for r in rows if r.status != 'PAID')
            except Exception as e:  # noqa: BLE001
                fail += 1
                self.message_user(request, f"{order.order_number}: {e}", level='error')
        self.message_user(request, f"Règlements payés: {ok} · à revoir: {fail}")

    # ------------------------- CUSTOMIZATIONS -------------------------

    def get_readonly_fields(self, request, obj=None):
        """Make certain fields readonly based on object state"""
        readonly = list(self.readonly_fields)
        
        if obj and obj.status in ['shipped', 'delivered', 'cancelled']:
            # Cannot edit orders that are shipped/delivered/cancelled
            readonly.extend(['status', 'payment_status', 'payment_method'])
        
        return readonly

    def has_delete_permission(self, request, obj=None):
        """Prevent deletion of non-pending orders"""
        if obj and obj.status != 'pending':
            return False
        return super().has_delete_permission(request, obj)
    
    @display(description='Total', ordering='total')

    @display(description='Total', ordering='total')

    def total_display(self, obj):
        """Display total with CFA formatting - FIXED"""
        # Format the number manually
        total_value = float(obj.total)
        # Format with thousand separators
        formatted_total = f"{total_value:,.0f}".replace(',', ' ')
        return format_html(
            '<span style="font-weight: 600; color: #2c3e50;">{} CFA</span>',
            formatted_total
        )

def get_pending_orders_count():
    """Get count of pending orders for badge, returns 0 if none"""
    from .models import Order
    try:
        return Order.objects.filter(status='pending').count()
    except:
        return 0
    

@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):
    list_display = [
        'id',
        'order_link',
        'product_link',
        'variant_info',
        'pending_badge',
        'quantity',
        'unit_price_display',
        'line_total_display'
    ]
    list_display_links = ('id', 'order_link')
    list_filter = ['order__status', 'order__created_at']
    search_fields = [
        'order__order_number',
        'product__name',
        'product__sku',
        'variant__sku'
    ]
    list_per_page = 50
    readonly_fields = ['line_total']

    @display(description='Commande', ordering='order__order_number')
    def order_link(self, obj):
        """Link to parent order"""
        return admin_link(
            "admin:catalog_order_change",
            obj.order_id,
            f"#{obj.order.order_number}"
        )

    @display(description='Produit', ordering='product__name')
    def product_link(self, obj):
        """Link to product"""
        return admin_link(
            "admin:catalog_product_change",
            obj.product_id,
            obj.product.name[:50]
        )

    @display(description='Variante')
    def variant_info(self, obj):
        """Display variant information if exists"""
        if obj.variant:
            details = []
            if obj.variant.size:
                details.append(f"Taille: {obj.variant.size}")
            if obj.variant.color:
                details.append(f"Couleur: {obj.variant.color}")
            if obj.variant.sku:
                details.append(f"SKU: {obj.variant.sku}")
            
            if details:
                return format_html(
                    '<span style="color: #666; font-size: 0.9rem;">{}</span>',
                    ' | '.join(details)
                )
        return '—'

    @display(description='Prix unitaire')
    def unit_price_display(self, obj):
        """Display unit price with CFA"""
        return format_html(
            '<span style="color: #2c3e50;">{:,.0f} CFA</span>',
            obj.unit_price
        )

    @display(description='Total ligne')
    def line_total_display(self, obj):
        """Display line total with CFA and bold"""
        return format_html(
            '<span style="font-weight: 600; color: #27ae60;">{:,.0f} CFA</span>',
            obj.line_total
        )
    
    @display(description='Nouvelles')
    def pending_badge(self, obj):
        """Show badge only for pending orders in the list"""
        if obj.status == 'pending':
            return format_html(
                '<span style="background-color: #e74c3c; color: white; '
                'padding: 2px 8px; border-radius: 12px; font-size: 0.7rem; '
                'font-weight: 600;">NOUVEAU</span>'
            )
        return ''

    def get_queryset(self, request):
        """Optimize queryset with select_related"""
        return super().get_queryset(request).select_related(
            'order', 'product', 'variant'
        )


# Add a custom filter for order status
class OrderStatusFilter(SimpleListFilter):
    title = 'Statut avancé'
    parameter_name = 'advanced_status'

    def lookups(self, request, model_admin):
        return (
            ('pending_payment', 'En attente de paiement'),
            ('paid_not_shipped', 'Payé non expédié'),
            ('shipped_not_delivered', 'Expédié non livré'),
            ('late_delivery', 'Livraison en retard (>5 jours)'),
        )

    def queryset(self, request, queryset):
        from django.utils import timezone
        from datetime import timedelta
        
        if self.value() == 'pending_payment':
            return queryset.filter(
                status='pending',
                payment_status='pending'
            )
        elif self.value() == 'paid_not_shipped':
            return queryset.filter(
                payment_status='paid',
                status__in=['pending', 'confirmed']
            )
        elif self.value() == 'shipped_not_delivered':
            return queryset.filter(
                status='shipped',
                delivered_at__isnull=True
            )
        elif self.value() == 'late_delivery':
            five_days_ago = timezone.now() - timedelta(days=5)
            return queryset.filter(
                status='shipped',
                shipped_at__lt=five_days_ago,
                delivered_at__isnull=True
            )
        return queryset

@admin.register(WaveWebhookEvent)
class WaveWebhookEventAdmin(admin.ModelAdmin):
    list_display = ["event_type", "event_id", "received_at", "processed_at"]
    list_filter = ["event_type", "received_at"]
    search_fields = ["event_id"]
    readonly_fields = ["event_id", "event_type", "payload", "received_at", "processed_at", "process_error"]

    def has_add_permission(self, request):
        return False


@admin.register(WhatsAppOutboundMessage)
class WhatsAppOutboundMessageAdmin(admin.ModelAdmin):
    """Chaque WhatsApp envoyé par Zayan, réussi ou non, avec la réponse de
    Sendmako : le premier endroit où regarder quand « un message n'arrive pas »."""
    list_display = ("created_at", "ok", "to", "kind", "short_text", "error")
    list_filter = ("ok", "kind")
    search_fields = ("to", "to_raw", "text", "error")
    readonly_fields = [f.name for f in WhatsAppOutboundMessage._meta.fields]

    @admin.display(description="Message")
    def short_text(self, obj):
        return (obj.text or "").splitlines()[0][:60] if obj.text else ""

    def has_add_permission(self, request):
        return False


@admin.register(WhatsAppInboundEvent)
class WhatsAppInboundEventAdmin(admin.ModelAdmin):
    list_display = ["from_number", "message_id", "received_at", "processed_at"]
    list_filter = ["received_at"]
    search_fields = ["message_id", "from_number"]
    readonly_fields = ["message_id", "from_number", "payload", "received_at", "processed_at", "process_error"]

    def has_add_permission(self, request):
        return False


@admin.register(WhatsAppConversation)
class WhatsAppConversationAdmin(admin.ModelAdmin):
    list_display = ["vendor", "phone", "pending_action", "last_message_at"]
    list_filter = ["pending_action"]
    search_fields = ["phone", "vendor__name"]
    readonly_fields = ["vendor", "phone", "pending_action", "slots", "history", "last_message_at"]

    def has_add_permission(self, request):
        return False


@admin.register(VendorSettlement)
class VendorSettlementAdmin(admin.ModelAdmin):
    list_display = ["order", "vendor", "net_amount", "status", "wave_payout_id", "paid_at", "created_at"]
    list_filter = ["status", "created_at"]
    search_fields = ["order__order_number", "vendor__name", "wave_payout_id"]
    readonly_fields = ["idempotency_key", "wave_payout_id", "wave_fee", "error_code",
                       "error_message", "paid_at", "created_at", "updated_at"]
    actions = ["run_payout", "repoll"]

    @admin.action(description="▶ Exécuter / relancer le paiement Wave")
    def run_payout(self, request, queryset):
        done = 0
        for s in queryset:
            settlement_service.execute_settlement(s)
            done += 1
        self.message_user(request, f"{done} règlement(s) traité(s).")

    @admin.action(description="🔄 Rafraîchir le statut (payouts en cours)")
    def repoll(self, request, queryset):
        for s in queryset:
            settlement_service.poll_settlement(s)
        self.message_user(request, "Statuts rafraîchis.")


@admin.register(CommissionEntry)
class CommissionEntryAdmin(admin.ModelAdmin):
    list_display = ["order", "vendor", "amount", "rate", "source", "status", "collected_at", "created_at"]
    list_filter = ["status", "source", "created_at"]
    search_fields = ["order__order_number", "vendor__name", "collected_ref"]
    readonly_fields = ["idempotency_key", "created_at", "updated_at"]


@admin.register(CommissionPayment)
class CommissionPaymentAdmin(admin.ModelAdmin):
    list_display = ["vendor", "amount", "status", "payout_status", "paid_at", "created_at"]
    list_filter = ["status", "payout_status", "created_at"]
    search_fields = ["vendor__name", "wave_transaction_id", "wave_checkout_session_id"]
    readonly_fields = ["entry_ids", "wave_checkout_session_id", "wave_launch_url", "wave_transaction_id",
                       "wave_checkout_expires_at", "paid_at", "payout_idempotency_key", "payout_wave_id",
                       "payout_error", "created_at", "updated_at"]

    def has_add_permission(self, request):
        return False


@admin.register(Driver)
class DriverAdmin(admin.ModelAdmin):
    list_display = ["name", "vendor", "phone", "vehicle_type", "is_active", "created_at"]
    list_filter = ["is_active", "vehicle_type"]
    search_fields = ["name", "full_name", "phone", "vendor__name"]
    autocomplete_fields = ["vendor"]


@admin.register(VendorQuartierDefault)
class VendorQuartierDefaultAdmin(admin.ModelAdmin):
    list_display = ["vendor", "quartier", "driver", "created_at"]
    list_filter = ["quartier"]
    search_fields = ["vendor__name", "quartier", "driver__name"]
    autocomplete_fields = ["vendor", "driver"]


@admin.register(Delivery)
class DeliveryAdmin(admin.ModelAdmin):
    list_display = ["order", "vendor", "driver", "status", "quartier",
                    "cod_amount", "cod_collected", "delivered_at", "created_at"]
    list_filter = ["status", "cod_collected", "quartier", "created_at"]
    search_fields = ["order__order_number", "order__customer_name", "driver__name", "vendor__name"]
    autocomplete_fields = ["order", "driver", "vendor"]
    readonly_fields = ["assigned_at", "picked_up_at", "out_at", "delivered_at",
                       "failed_at", "created_at", "updated_at"]
    actions = ["mark_out_for_delivery", "mark_delivered"]

    @admin.action(description="🛵 Marquer « en livraison »")
    def mark_out_for_delivery(self, request, queryset):
        n = 0
        for d in queryset:
            try:
                delivery_service.set_status(d, DeliveryStatus.OUT_FOR_DELIVERY)
                n += 1
            except delivery_service.DeliveryError as e:
                self.message_user(request, f"{d.order.order_number}: {e}", level="error")
        self.message_user(request, f"{n} livraison(s) mise(s) à jour.")

    @admin.action(description="✅ Marquer « livrée » (déclenche le paiement vendeur)")
    def mark_delivered(self, request, queryset):
        n = 0
        for d in queryset:
            try:
                delivery_service.set_status(d, DeliveryStatus.DELIVERED)
                n += 1
            except delivery_service.DeliveryError as e:
                self.message_user(request, f"{d.order.order_number}: {e}", level="error")
        self.message_user(request, f"{n} livraison(s) marquée(s) livrée(s).")


@admin.register(Refund)
class RefundAdmin(admin.ModelAdmin):
    list_display = ["order", "amount", "channel", "status", "wave_refund_id", "created_at"]
    list_filter = ["status", "channel", "created_at"]
    search_fields = ["order__order_number", "wave_refund_id"]
    readonly_fields = ["idempotency_key", "wave_refund_id", "created_at", "updated_at"]


@admin.register(Claim)
class ClaimAdmin(admin.ModelAdmin):
    list_display = ["order", "opened_by_role", "reason", "status", "resolved_at", "created_at"]
    list_filter = ["status", "reason", "opened_by_role", "created_at"]
    search_fields = ["order__order_number", "contact_phone", "detail"]
    readonly_fields = ["created_at", "updated_at", "resolved_at"]

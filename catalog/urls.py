from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    ProductViewSet,
    CategoryViewSet,
    ProductVariantViewSet,
    FournisseurViewSet,
    GammeViewSet,
    CartViewSet,
    OrderViewSet,
    OrderItemViewSet,
    ProductImageViewSet,
    ProductVideoViewSet,
    MarketingImageViewSet,
    UnitViewSet,
    ProductAttributeViewSet,
    ProductAttributeValueViewSet,
    LocationViewSet,
    ExpenseViewSet,
    validate_stock,
    validate_cart_stock,
    shipping_estimate,
)
from .wave_views import create_wave_checkout, wave_checkout_status, wave_webhook
from .whatsapp_views import sendmako_webhook
from .driver_space_views import DriverDeliveryViewSet, driver_statement
from .ai_views import generate_product_description
from .delivery_views import (
    DriverViewSet, DeliveryViewSet, QuartierDefaultViewSet, delivery_accounts, driver_stats,
)
from .refund_views import (
    ClaimViewSet, cancel_order_view, vendor_reject_view, order_claim_view,
    reverse_settlement_view,
)

router = DefaultRouter()
# Using lookup_field='slug' in the View allows /api/products/some-slug/
# If you want to use UUID for lookup, remove lookup_field from views and use /api/products/<uuid>/
router.register(r'products', ProductViewSet, basename='product')
router.register(r'categories', CategoryViewSet, basename='category')
router.register(r'variants', ProductVariantViewSet, basename='variant')
router.register(r'suppliers', FournisseurViewSet, basename='supplier')
router.register(r'gammes', GammeViewSet, basename='gamme')
router.register(r'cart', CartViewSet, basename='cart')
router.register(r'orders', OrderViewSet, basename='order')
router.register(r'order-items', OrderItemViewSet, basename='order-item')
router.register(r'livreur/livraisons', DriverDeliveryViewSet, basename='driver-delivery')
router.register(r'product-images', ProductImageViewSet, basename='product-image')
router.register(r'product-videos', ProductVideoViewSet, basename='product-video')
router.register(r'marketing-images', MarketingImageViewSet, basename='marketing-image')
router.register(r'units', UnitViewSet, basename='unit')
router.register(r'product-attributes', ProductAttributeViewSet, basename='product-attribute')
router.register(r'product-attribute-values', ProductAttributeValueViewSet, basename='product-attribute-value')
router.register(r'locations', LocationViewSet, basename='location')
router.register(r'expenses', ExpenseViewSet, basename='expense')
router.register(r'delivery/drivers', DriverViewSet, basename='driver')
router.register(r'delivery/deliveries', DeliveryViewSet, basename='delivery')
router.register(r'delivery/quartier-defaults', QuartierDefaultViewSet, basename='quartier-default')
router.register(r'admin/claims', ClaimViewSet, basename='claim')

urlpatterns = [
    path('', include(router.urls)),
    path('products-check/validate-stock/', validate_stock, name='validate-stock'),
    path('products-check/validate-cart/', validate_cart_stock, name='validate-cart'),
    path('products-check/shipping-estimate/', shipping_estimate, name='shipping-estimate'),
    path('ai/product-description/', generate_product_description, name='ai-product-description'),
    path('delivery/driver-stats/', driver_stats, name='driver-stats'),
    path('delivery/comptes/', delivery_accounts, name='delivery-accounts'),
    path('livreur/releve/', driver_statement, name='driver-statement'),
    path('orders/<str:order_number>/cancel/', cancel_order_view, name='order-cancel'),
    path('orders/<str:order_number>/vendor-reject/', vendor_reject_view, name='order-vendor-reject'),
    path('orders/<str:order_number>/claim/', order_claim_view, name='order-claim'),
    path('admin/settlements/<uuid:pk>/reverse/', reverse_settlement_view, name='settlement-reverse'),
    path('checkout/wave/', create_wave_checkout, name='wave-checkout-create'),
    path('checkout/wave/<str:order_number>/', wave_checkout_status, name='wave-checkout-status'),
    path('webhooks/wave/', wave_webhook, name='wave-webhook'),
    # Alias — the Wave portal webhook is registered at /api/finance/webhooks/wave/
    path('finance/webhooks/wave/', wave_webhook, name='wave-webhook-finance-alias'),
    path('webhooks/sendmako/', sendmako_webhook, name='sendmako-webhook'),
]
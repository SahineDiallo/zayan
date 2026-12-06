from django.contrib import admin
from django.urls import path
from django.conf import settings
from django.conf.urls.static import static
from django.urls import include
from catalog.views import category_tree_view, category_subtree_view
from vendors.views import plans_list, public_marketing_stats, public_product_sitemap, public_vendor_sitemap
from vendors.subscription_views import (
    subscription_state, subscription_pay, subscription_reconcile,
    subscription_request_upgrade, subscription_cancel_pending_upgrade, subscription_upgrade, subscription_preview,
    commission_pay, commission_reconcile,
)
from vendors import analytics_views as av


urlpatterns = [
    path("", include("pages.urls")),
    path('zayan-administrateur/', admin.site.urls),
    path("api/", include("storefront.urls")),
    path("api/", include("catalog.urls")),
    path("api/invoicing/", include("invoicing.urls")),
    path("api/accounts/", include("accounts.urls")),
    path("api/plans/", plans_list, name="plans-list"),
    path("api/public/marketing-stats/", public_marketing_stats, name="public-marketing-stats"),
    path("api/public/vendor-sitemap/", public_vendor_sitemap, name="public-vendor-sitemap"),
    path("api/public/product-sitemap/", public_product_sitemap, name="public-product-sitemap"),
    path("api/subscription/", subscription_state, name="subscription-state"),
    path("api/subscription/pay/", subscription_pay, name="subscription-pay"),
    path("api/subscription/reconcile/<str:payment_id>/", subscription_reconcile, name="subscription-reconcile"),
    path("api/subscription/request-upgrade/", subscription_request_upgrade, name="subscription-request-upgrade"),
    path("api/subscription/upgrade/", subscription_upgrade, name="subscription-upgrade"),
    path("api/subscription/preview/", subscription_preview, name="subscription-preview"),
    path("api/subscription/cancel-pending-upgrade/", subscription_cancel_pending_upgrade, name="subscription-cancel-pending-upgrade"),
    path("api/commission/pay/", commission_pay, name="commission-pay"),
    path("api/commission/reconcile/<str:payment_id>/", commission_reconcile, name="commission-reconcile"),
    path("api/admin/analytics/overview/", av.analytics_overview),
    path("api/admin/analytics/timeseries/", av.analytics_timeseries),
    path("api/admin/analytics/relances/", av.analytics_relances),
    path("api/admin/analytics/payments/", av.analytics_payments),
    path("api/admin/analytics/relance/<str:vendor_id>/", av.analytics_relance),
    path("api/admin/analytics/sweep/<str:payment_id>/", av.analytics_sweep_retry),
    path("api/admin/analytics/orders/", av.analytics_orders),
    path("api/admin/analytics/vendors/", av.analytics_vendors),
    path("api/admin/analytics/vendors/<str:vendor_id>/toggle-active/", av.analytics_vendor_toggle_active),
    path("api/vendors/", include("vendors.urls")),
    path("api/cart/", include("cart.urls")),
    path("cart/", include("cart.urls")),
    path('categories/tree/', category_tree_view, name='category-tree'),
    path('categories/<slug:slug>/subtree/', category_subtree_view, name='category-subtree'),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

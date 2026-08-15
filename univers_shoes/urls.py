from django.contrib import admin
from django.urls import path
from django.conf import settings
from django.conf.urls.static import static
from django.urls import include
from catalog.views import category_tree_view, category_subtree_view


urlpatterns = [
    path("", include("pages.urls")),
    path('zayan-administrateur/', admin.site.urls),
    path("api/", include("catalog.urls")),
    path("api/accounts/", include("accounts.urls")),
    path("api/vendors/", include("vendors.urls")),
    path("api/cart/", include("cart.urls")),
    path("cart/", include("cart.urls")),
    path("orders/", include("orders.urls")),
    path("payments/", include("payments.urls")),
    path("dashboard/", include("dashboard.urls")),
    path('categories/tree/', category_tree_view, name='category-tree'),
    path('categories/<slug:slug>/subtree/', category_subtree_view, name='category-subtree'),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

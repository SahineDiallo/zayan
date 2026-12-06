from django.urls import path

from . import views

urlpatterns = [
    path("storefront/draft/", views.draft, name="storefront-draft"),
    path("storefront/publish/", views.publish, name="storefront-publish"),
    path("storefront/discard/", views.discard, name="storefront-discard"),
    path("storefront/preview/", views.preview, name="storefront-preview"),
    path("storefront/images/", views.images, name="storefront-images"),
    path("storefront/images/<uuid:pk>/", views.image_detail, name="storefront-image-detail"),
    path("public/shops/<slug:slug>/storefront/", views.public_storefront, name="public-shop-storefront"),
]

from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    VendorBannerViewSet, VendorDeliveryZoneViewSet, onboarding, onboarding_shared, VendorStaffViewSet, VendorTestimonialViewSet, VendorViewSet,
)

router = DefaultRouter()
router.register(r"delivery-zones", VendorDeliveryZoneViewSet, basename="vendor-delivery-zone")
router.register(r"banners", VendorBannerViewSet, basename="vendor-banner")
router.register(r"testimonials", VendorTestimonialViewSet, basename="vendor-testimonial")
router.register(r"staff", VendorStaffViewSet, basename="vendor-staff")
router.register(r"", VendorViewSet, basename="vendor")

# Avant le routeur : VendorViewSet, monté sur "" avec lookup_field="slug",
# prendrait sinon « onboarding » pour l'adresse d'une boutique.
urlpatterns = [
    path("onboarding/", onboarding, name="vendor-onboarding"),
    path("onboarding/shared/", onboarding_shared, name="vendor-onboarding-shared"),
] + router.urls

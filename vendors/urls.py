from django.urls import path
from rest_framework.routers import DefaultRouter

from .notification_views import (
    notification_list, notification_seen, push_key, push_subscribe, push_unsubscribe,
)
from .todo_views import to_process
from .whatsapp_link_views import whatsapp_link_view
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
    path("a-traiter/", to_process, name="vendor-to-process"),
    path("whatsapp-liaison/", whatsapp_link_view, name="vendor-whatsapp-link"),
    path("onboarding/", onboarding, name="vendor-onboarding"),
    path("onboarding/shared/", onboarding_shared, name="vendor-onboarding-shared"),
    path("notifications/", notification_list, name="vendor-notifications"),
    path("notifications/seen/", notification_seen, name="vendor-notifications-seen"),
    path("push/key/", push_key, name="vendor-push-key"),
    path("push/subscriptions/", push_subscribe, name="vendor-push-subscribe"),
    path("push/subscriptions/delete/", push_unsubscribe, name="vendor-push-unsubscribe"),
] + router.urls

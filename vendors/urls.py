from rest_framework.routers import DefaultRouter

from .views import VendorBannerViewSet, VendorDeliveryZoneViewSet, VendorViewSet

router = DefaultRouter()
router.register(r"delivery-zones", VendorDeliveryZoneViewSet, basename="vendor-delivery-zone")
router.register(r"banners", VendorBannerViewSet, basename="vendor-banner")
router.register(r"", VendorViewSet, basename="vendor")

urlpatterns = router.urls

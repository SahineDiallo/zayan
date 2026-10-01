from rest_framework.routers import DefaultRouter

from .views import ClientViewSet, InvoiceDocumentViewSet

router = DefaultRouter()
router.register(r"documents", InvoiceDocumentViewSet, basename="invoice-document")
router.register(r"clients", ClientViewSet, basename="invoice-client")

urlpatterns = router.urls

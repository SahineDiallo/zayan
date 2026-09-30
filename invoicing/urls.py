from rest_framework.routers import DefaultRouter

from .views import InvoiceDocumentViewSet

router = DefaultRouter()
router.register(r"documents", InvoiceDocumentViewSet, basename="invoice-document")

urlpatterns = router.urls

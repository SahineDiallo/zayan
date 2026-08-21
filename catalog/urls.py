from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    ProductViewSet,
    CategoryViewSet,
    ProductVariantViewSet,
    FournisseurViewSet,
    CartViewSet,
    OrderViewSet,
    OrderItemViewSet,
    ProductImageViewSet,
    ProductVideoViewSet,
    UnitViewSet,
    ProductAttributeViewSet,
    ProductAttributeValueViewSet,
    validate_stock,
    validate_cart_stock
)

router = DefaultRouter()
# Using lookup_field='slug' in the View allows /api/products/some-slug/
# If you want to use UUID for lookup, remove lookup_field from views and use /api/products/<uuid>/
router.register(r'products', ProductViewSet, basename='product')
router.register(r'categories', CategoryViewSet, basename='category')
router.register(r'variants', ProductVariantViewSet, basename='variant')
router.register(r'suppliers', FournisseurViewSet, basename='supplier')
router.register(r'cart', CartViewSet, basename='cart')
router.register(r'orders', OrderViewSet, basename='order')
router.register(r'order-items', OrderItemViewSet, basename='order-item')
router.register(r'product-images', ProductImageViewSet, basename='product-image')
router.register(r'product-videos', ProductVideoViewSet, basename='product-video')
router.register(r'units', UnitViewSet, basename='unit')
router.register(r'product-attributes', ProductAttributeViewSet, basename='product-attribute')
router.register(r'product-attribute-values', ProductAttributeValueViewSet, basename='product-attribute-value')

urlpatterns = [
    path('', include(router.urls)),
    path('products-check/validate-stock/', validate_stock, name='validate-stock'),
    path('products-check/validate-cart/', validate_cart_stock, name='validate-cart'),
]
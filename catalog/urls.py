from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    ProductViewSet, 
    CategoryViewSet, 
    ProductVariantViewSet,
    FournisseurViewSet, 
    CartViewSet, 
    OrderViewSet,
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

urlpatterns = [
    path('', include(router.urls)),
    path('products-check/validate-stock/', validate_stock, name='validate-stock'),
    path('products-check/validate-cart/', validate_cart_stock, name='validate-cart'),
]
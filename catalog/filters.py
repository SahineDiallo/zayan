# catalog/filters.py
import django_filters
from django.db.models import Min, Q
from .models import Product, Category

class ProductFilter(django_filters.FilterSet):
    # Filter by Category Slug
    category = django_filters.CharFilter(method='filter_by_category')
    
    # Filter by Price Range (Min)
    min_price = django_filters.NumberFilter(method='filter_min_price')
    
    # Filter by Price Range (Max)
    max_price = django_filters.NumberFilter(method='filter_max_price')
    
    # Filter by Supplier (Fournisseur) ID or Slug
    fournisseur = django_filters.CharFilter(field_name='fournisseur__slug')
    
    # Search filter (optional)
    search = django_filters.CharFilter(method='filter_search')
    
    class Meta:
        model = Product
        fields = ['category', 'fournisseur', 'slug', 'is_active']

    def filter_by_category(self, queryset, name, value):
        """
        Filter products by category slug.
        Can be a single slug or multiple slugs separated by commas.
        """
        if not value:
            return queryset
        
        # Split by commas if multiple categories
        category_slugs = [slug.strip() for slug in value.split(',') if slug.strip()]
        
        # Get categories
        categories = Category.objects.filter(
            slug__in=category_slugs, 
            is_active=True
        )
        
        if not categories.exists():
            return queryset.none()
        
        # Filter by category (direct relationship only)
        return queryset.filter(category__in=categories)
    
    def filter_min_price(self, queryset, name, value):
        # Annotate each product with its minimum variant price, then filter
        return queryset.annotate(min_price=Min('variants__price')).filter(min_price__gte=value)

    def filter_max_price(self, queryset, name, value):
        return queryset.annotate(min_price=Min('variants__price')).filter(min_price__lte=value)
    
    def filter_search(self, queryset, name, value):
        """Search in product name and description"""
        if not value:
            return queryset
        
        return queryset.filter(
            Q(name__icontains=value) |
            Q(description__icontains=value)
        )
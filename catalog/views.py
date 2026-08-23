from itertools import product as cartesian_product

from rest_framework import viewsets
from rest_framework.filters import SearchFilter, OrderingFilter
from rest_framework.decorators import api_view
from rest_framework.response import Response
from django.http import JsonResponse
from rest_framework import status
from django.shortcuts import get_object_or_404
from .models import (
    Category, Product, ProductVariant,
    Fournisseur, GammeDeProduit, Cart, CartItem, Order, OrderItem, OrderStatus,
    Unit, ProductAttribute, ProductAttributeValue, ProductImage, ProductVideo,
)
from .serializers import (
    CategorySerializer,
    ProductSerializer,
    ProductVariantSerializer,
    FournisseurSerializer,
    GammeDeProduitSerializer,
    CategoryTreeSerializer,
    CartSerializer,
    OrderSerializer,
    VendorOrderSerializer,
    OrderItemStatusSerializer,
    UnitSerializer,
    ProductAttributeSerializer,
    ProductAttributeValueSerializer,
    ProductImageSerializer,
    ProductVideoSerializer,
)
from .permissions import (
    IsProductVendorStaffOrReadOnly,
    IsVendorForCreateElseAdmin,
    IsOrderParticipant,
    IsOrderItemVendorStaffOrAdmin,
)
from rest_framework import mixins
from vendors.models import Vendor, VendorStaff
from django.db.models import Q, Count, Min, Sum, F
from django.db.models.functions import Coalesce, TruncDate
from django.utils import timezone
from datetime import timedelta, date
from rest_framework.pagination import PageNumberPagination
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from catalog.services.whatsapp import whatsapp_service
import logging

logger = logging.getLogger(__name__)


class StandardResultsSetPagination(PageNumberPagination):
    page_size = 24
    page_size_query_param = 'page_size'
    max_page_size = 100

    def get_paginated_response(self, data):
        return Response({
            'count': self.page.paginator.count,
            'total_pages': self.page.paginator.num_pages,
            'current_page': self.page.number,
            'next': self.get_next_link(),
            'previous': self.get_previous_link(),
            'results': data
        })


class FournisseurViewSet(viewsets.ModelViewSet):
    queryset = Fournisseur.objects.all()
    serializer_class = FournisseurSerializer

class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer

@api_view(['GET'])
def category_tree_view(request):
    """
    Returns the category hierarchy structure.
    - If slug is provided: Returns the parent category and its immediate children
    - If no slug: Returns all root categories
    """
    slug = request.GET.get('slug', None)
    print("Requested category slug:", slug)
    if slug:
        try:
            # Get specific category
            category = Category.objects.get(slug=slug, is_active=True)
            # Get only immediate children
            children = Category.objects.filter(parent=category, is_active=True)
            serializer = CategoryTreeSerializer(children, many=True)
            return JsonResponse({
                'parent': {
                    'pkId': category.id,
                    'name': category.name,
                    'slug': category.slug,
                    'description': category.description,
                    'image': category.image.url if category.image else None,
                },
                'children': serializer.data
            })
        except Category.DoesNotExist:
            return JsonResponse({'error': 'Category not found'}, status=404)
    else:
        # Get all root categories
        root_categories = Category.objects.filter(parent=None, is_active=True)
        print(f"Found {root_categories.count()} root categories")
        serializer = CategoryTreeSerializer(root_categories, many=True)
        return JsonResponse({'children': serializer.data})

@api_view(['GET'])
def category_subtree_view(request, slug):
    """
    Returns category tree with product counts.
    Efficiently calculates product counts including descendants.
    """
    try:
        category = Category.objects.get(slug=slug, is_active=True)
        
        # Get all descendant IDs
        descendant_ids = category.get_all_descendant_ids(include_self=True)
        
        # Get categories with product counts
        categories_with_counts = Category.objects.filter(
            id__in=descendant_ids,
            is_active=True
        ).annotate(
            product_count=Count('products', filter=Q(products__is_active=True))
        ).order_by('level', 'name')
        
        # Build tree structure - FIXED to avoid recursion
        tree = build_category_tree_fixed(categories_with_counts, category.id)
        
        return Response({
            'parent': CategorySerializer(category).data,
            'children': tree,
            'total_products': sum(cat.product_count for cat in categories_with_counts)
        })
        
    except Category.DoesNotExist:
        return Response({'error': 'Category not found'}, status=404)

def build_category_tree_fixed(categories, root_id):
    """Helper to build tree structure from flat list - FIXED VERSION."""
    # First, build a map for quick lookups
    category_map = {}
    for category in categories:
        category_map[category.id] = {
            'data': category,
            'children': []
        }
    
    # Build the tree structure
    for category in categories:
        if category.id == root_id:
            continue  # Skip the root itself for children list
        
        parent_id = category.parent_id
        if parent_id in category_map:
            category_map[parent_id]['children'].append(category)
        elif parent_id is None or parent_id == root_id:
            # This is a direct child of the root
            pass
    
    # Get the root's direct children
    root_children = []
    for category in categories:
        if category.parent_id == root_id:
            # Build node for this child
            node = CategorySerializer(category).data
            node['children'] = build_children_recursive(category.id, category_map)
            root_children.append(node)
    
    return root_children

def build_children_recursive(category_id, category_map):
    """Recursively build children for a category."""
    if category_id not in category_map:
        return []
    
    children_data = []
    for child in category_map[category_id]['children']:
        node = CategorySerializer(child).data
        node['children'] = build_children_recursive(child.id, category_map)
        children_data.append(node)
    
    return children_data

# Alternative simpler version without recursion
def build_category_tree_simple(categories, root_id):
    """Simpler version without deep recursion."""
    # Filter categories that are descendants of root
    root_descendants = categories.filter(
        Q(id=root_id) | 
        Q(parent_id=root_id) |
        Q(parent__parent_id=root_id) |
        Q(parent__parent__parent_id=root_id)  # Limit depth to avoid recursion
    ).distinct()
    
    # Build a simple tree structure
    categories_by_parent = {}
    for category in root_descendants:
        parent_id = category.parent_id or 0  # Use 0 for root
        if parent_id not in categories_by_parent:
            categories_by_parent[parent_id] = []
        categories_by_parent[parent_id].append(category)
    
    # Build tree starting from root's children
    def build_tree(parent_id):
        children = []
        for child in categories_by_parent.get(parent_id, []):
            if child.id == root_id:
                continue  # Skip the root itself
            node = CategorySerializer(child).data
            node['children'] = build_tree(child.id)
            children.append(node)
        return children
    
    return build_tree(root_id)

class ProductViewSet(viewsets.ModelViewSet):
    # Mirrors the frontend's own LOW_STOCK_THRESHOLD (produits/page.tsx) — single
    # source of truth for the inventory report's stock-health threshold.
    LOW_STOCK_THRESHOLD = 5
    INVENTORY_SALES_WINDOW_DAYS = 90

    serializer_class = ProductSerializer
    pagination_class = StandardResultsSetPagination
    # filterset_class = ProductFilter
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['name', 'description']
    # 'price' deliberately excluded: it isn't a real field (see get_queryset's
    # effective_min_price annotation) — DRF's OrderingFilter would call
    # order_by('price') directly and crash, bypassing that custom logic.
    ordering_fields = ['name', 'created_at']
    lookup_field = 'slug'
    permission_classes = [IsProductVendorStaffOrReadOnly]

    # FIXED: Added ordering to avoid pagination warning
    queryset = Product.objects.all().select_related(
        'category', 'fournisseur', 'vendor', 'unit'
    ).prefetch_related(
        'variants', 'images'
    ).order_by('-created_at')  # Add default ordering

    def get_queryset(self):
        """
        Override to efficiently filter products by category and its descendants.
        """
        queryset = self.queryset

        # ============================================
        # 0. VISIBILITY — public sees only active products; a vendor can
        #    always see (and therefore retrieve/edit) their own, including
        #    drafts (is_active=False). Without this, get_object() (used by
        #    retrieve/update/destroy, not just list) would 404 a vendor
        #    trying to open their own unpublished product.
        # ============================================
        user = self.request.user
        if user.is_authenticated:
            if not user.is_staff:
                queryset = queryset.filter(Q(is_active=True) | Q(vendor__staff__user=user)).distinct()
        else:
            queryset = queryset.filter(is_active=True)

        # ============================================
        # 0b. VENDOR FILTER (for a vendor's public storefront catalog)
        # ============================================
        vendor_slug = self.request.query_params.get('vendor')
        if vendor_slug:
            queryset = queryset.filter(vendor__slug=vendor_slug)

        # ============================================
        # 1. BASE CATEGORY FILTER (from URL)
        # ============================================
        base_category_slug = self.request.query_params.get('category')
        
        if base_category_slug:
            try:
                base_category = Category.objects.get(slug=base_category_slug, is_active=True)
                
                # Get all descendant category IDs for the base category
                base_descendant_ids = base_category.get_all_descendant_ids(include_self=True)                
                # Start with filtering by base category descendants
                queryset = queryset.filter(category_id__in=base_descendant_ids)
                
            except Category.DoesNotExist:
                pass
        
        # ============================================
        # 2. ADDITIONAL CATEGORIES FILTER (from filter sidebar)
        # ============================================
        categories_param = self.request.query_params.get('categories')
        
        if categories_param:
            category_slugs = [slug.strip() for slug in categories_param.split(',') if slug.strip()]
            if category_slugs:
                all_filter_category_ids = set()
                
                for slug in category_slugs:
                    try:
                        filter_category = Category.objects.get(slug=slug, is_active=True)
                        
                        # If this is a Level 1 category, get all its descendants
                        if filter_category.level == 0:  # Assuming level 0 is root/Level 1
                            descendant_ids = filter_category.get_all_descendant_ids(include_self=True)
                        else:
                            # If it's a subcategory, just get its ID
                            descendant_ids = [filter_category.id]
                        
                        all_filter_category_ids.update(descendant_ids)
                        print(f"📊 Filter category '{filter_category.name}' adds {len(descendant_ids)} category IDs")
                        
                    except Category.DoesNotExist:
                        print(f"⚠️ Filter category '{slug}' not found")
                        continue
                
                if all_filter_category_ids:
                    print(f"📊 Filtering by {len(all_filter_category_ids)} additional category IDs")
                    # INTERSECTION: Products must be in BOTH base category AND filter categories
                    queryset = queryset.filter(category_id__in=all_filter_category_ids)
        
        # ============================================
        # 3. SUBCATEGORIES FILTER (specific subcategories)
        # ============================================
        subcategories_param = self.request.query_params.get('subcategories')
        
        if subcategories_param:
            subcategory_slugs = [slug.strip() for slug in subcategories_param.split(',') if slug.strip()]
            if subcategory_slugs:
                subcategories = Category.objects.filter(slug__in=subcategory_slugs, is_active=True)
                if subcategories.exists():
                    # INTERSECTION: Products must be in base category AND these specific subcategories
                    queryset = queryset.filter(category__in=subcategories)
        
        # ============================================
        # 4. PRICE FILTER
        # ============================================
        min_price = self.request.query_params.get('min_price')
        max_price = self.request.query_params.get('max_price')
        ordering = self.request.query_params.get('ordering')

        # Product.min_price is a Python @property (promo price if any active
        # variant has one, else the cheapest active variant's price) — not a
        # real field, so it can't be filtered or ordered on directly. Annotate
        # the same computation via the DB instead, whenever either is needed.
        needs_price_annotation = bool(min_price or max_price or ordering in ('price', '-price'))
        if needs_price_annotation:
            queryset = queryset.annotate(
                effective_min_price=Coalesce(
                    Min('variants__promo_price', filter=Q(variants__is_active=True, variants__promo_price__isnull=False)),
                    Min('variants__price', filter=Q(variants__is_active=True)),
                )
            )

        if min_price or max_price:
            price_filter = Q()
            if min_price:
                try:
                    price_filter &= Q(effective_min_price__gte=float(min_price))
                except (ValueError, TypeError):
                    pass
            if max_price:
                try:
                    price_filter &= Q(effective_min_price__lte=float(max_price))
                except (ValueError, TypeError):
                    pass
            queryset = queryset.filter(price_filter)
        
        # ============================================
        # 4b. PROMO / ON-SALE FILTER
        # ============================================
        promo_param = self.request.query_params.get('promo')
        if promo_param in ('1', 'true', 'True'):
            queryset = queryset.filter(
                variants__promo_price__isnull=False, variants__is_active=True
            ).distinct()

        # ============================================
        # 5. SEARCH FILTER
        # ============================================
        search = self.request.query_params.get('search')
        
        if search:
            # Search overrides category filtering
            queryset = queryset.filter(
                Q(name__icontains=search) |
                Q(description__icontains=search)
            )
        
        # ============================================
        # 6. ORDERING
        # ============================================
        if ordering:
            price_ordering = {'price': 'effective_min_price', '-price': '-effective_min_price'}
            queryset = queryset.order_by(price_ordering.get(ordering, ordering))
        
        print(f"📊 Final queryset count: {queryset.count()}")
        return queryset

    def get_descendant_ids_for_category(self, category):
        """Helper method to get descendant IDs for a category."""
        # Use the method from your Category model
        if hasattr(category, 'get_all_descendant_ids'):
            return category.get_all_descendant_ids(include_self=True)
        
        # Fallback if method doesn't exist
        def collect_ids(cat):
            ids = [cat.id]
            for child in cat.children.filter(is_active=True):
                ids.extend(collect_ids(child))
            return ids
        
        return collect_ids(category)
    
    # Remove the caching decorator for now to debug
    def list(self, request, *args, **kwargs):
        """
        Override list to add debugging.
        """
        queryset = self.filter_queryset(self.get_queryset())

        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    def _check_vendor_ownership(self, vendor):
        user = self.request.user
        if user.is_staff or VendorStaff.objects.filter(vendor=vendor, user=user).exists():
            return
        raise PermissionDenied("Vous n'êtes pas autorisé à modifier ce produit.")

    def perform_create(self, serializer):
        vendor_id = self.request.data.get("vendor")
        vendor = get_object_or_404(Vendor, pk=vendor_id) if vendor_id else None
        if vendor:
            self._check_vendor_ownership(vendor)
        elif not self.request.user.is_staff:
            raise PermissionDenied("Un produit doit être rattaché à une boutique.")
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        if serializer.instance.vendor:
            self._check_vendor_ownership(serializer.instance.vendor)
        elif not self.request.user.is_staff:
            raise PermissionDenied("Vous n'êtes pas autorisé à modifier ce produit.")
        serializer.save()

    def perform_destroy(self, instance):
        if instance.vendor:
            self._check_vendor_ownership(instance.vendor)
        elif not self.request.user.is_staff:
            raise PermissionDenied("Vous n'êtes pas autorisé à supprimer ce produit.")
        instance.delete()

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def mine(self, request):
        """All of the requesting user's own products — active AND draft — across every
        vendor shop they staff. Powers the vendor dashboard's product list."""
        products = Product.objects.filter(vendor__staff__user=request.user).distinct().select_related(
            'category', 'fournisseur', 'vendor', 'unit'
        ).prefetch_related('variants', 'images').order_by('-created_at')

        is_active_param = request.query_params.get('is_active')
        if is_active_param in ('true', 'True', '1'):
            products = products.filter(is_active=True)
        elif is_active_param in ('false', 'False', '0'):
            products = products.filter(is_active=False)

        # This viewset's SearchFilter/OrderingFilter (search_fields/ordering_fields
        # above) only apply automatically to list() — a custom @action has to opt
        # in explicitly. Deliberately not routed through self.get_queryset(): that
        # applies the public-catalog visibility/category/price machinery, which
        # has nothing to do with "my products" and could react to stray params.
        products = self.filter_queryset(products)

        page = self.paginate_queryset(products)
        serializer = self.get_serializer(page if page is not None else products, many=True)
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)

    @action(detail=False, methods=["post"], permission_classes=[IsAuthenticated])
    def bulk(self, request):
        """Bulk activate/deactivate/delete, scoped to the requester's own products.
        Ownership is enforced by construction — any id that isn't one of the
        requester's own products is silently dropped from the batch, not 403'd."""
        action_name = request.data.get('action')
        product_ids = request.data.get('product_ids') or []
        if action_name not in ('activate', 'deactivate', 'delete'):
            raise ValidationError("action doit être 'activate', 'deactivate' ou 'delete'.")
        if not isinstance(product_ids, list) or not product_ids:
            raise ValidationError("product_ids doit être une liste non vide.")

        qs = Product.objects.filter(id__in=product_ids, vendor__staff__user=request.user).distinct()

        if action_name == 'delete':
            with transaction.atomic():
                affected = qs.count()
                qs.delete()
        else:
            # QuerySet.update() bypasses Model.save(), so the auto_now
            # updated_at field (only touched by save()) needs setting explicitly.
            affected = qs.update(is_active=(action_name == 'activate'), updated_at=timezone.now())

        return Response({'action': action_name, 'affected': affected})

    @staticmethod
    def _has_real_image(image_field):
        """ImageField.image defaults to a placeholder path rather than being
        empty/null (same on ProductVariant.image and Product.image), so a bare
        truthiness check always passes even when nothing real was uploaded.
        Mirrors the frontend's hasRealImage() (frontend/src/lib/utils.ts)."""
        return bool(image_field) and 'product-default.png' not in image_field.name

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def inventory(self, request):
        """Per-variant inventory report: stock, avg monthly sales velocity,
        months of stock remaining, and stock value. Scoped to every vendor
        shop the requester staffs, same idiom as mine()/bulk()."""
        vendor_ids = set(Vendor.objects.filter(staff__user=request.user).values_list('id', flat=True))

        qs = ProductVariant.objects.filter(
            product__vendor_id__in=vendor_ids
        ).select_related('product').prefetch_related('attribute_values__attribute')

        search = request.query_params.get('search')
        if search:
            qs = qs.filter(Q(product__name__icontains=search) | Q(sku__icontains=search))

        stock_status_param = request.query_params.get('stock_status', 'all')
        if stock_status_param == 'out':
            qs = qs.filter(stock=0)
        elif stock_status_param == 'low':
            qs = qs.filter(stock__gt=0, stock__lt=self.LOW_STOCK_THRESHOLD)

        # stock_value is computable in SQL (both operands are model fields), so
        # it's sortable — unlike avg_monthly_sales/months_remaining below, which
        # depend on a separate aggregated OrderItem lookup and aren't offered as
        # sort options; this report's useful sorts are "most urgent" (stock) and
        # "most valuable" (stock_value).
        qs = qs.annotate(computed_stock_value=F('stock') * F('price'))
        ordering_map = {
            'stock': 'stock', '-stock': '-stock',
            'stock_value': 'computed_stock_value', '-stock_value': '-computed_stock_value',
            'name': 'product__name', '-name': '-product__name',
        }
        qs = qs.order_by(ordering_map.get(request.query_params.get('ordering'), 'stock'))

        # Summary over the full filtered queryset (search + stock_status
        # applied, before pagination) so the summary tiles always match what
        # the filtered table is currently showing.
        summary_agg = qs.aggregate(
            total_units=Sum('stock'),
            total_value=Sum(F('stock') * F('price')),
            out_of_stock=Count('id', filter=Q(stock=0)),
            low_stock=Count('id', filter=Q(stock__gt=0, stock__lt=self.LOW_STOCK_THRESHOLD)),
        )
        summary = {
            'total_units_in_stock': summary_agg['total_units'] or 0,
            'total_stock_value': float(summary_agg['total_value'] or 0),
            'out_of_stock_count': summary_agg['out_of_stock'],
            'low_stock_count': summary_agg['low_stock'],
        }

        page = self.paginate_queryset(qs)
        variants = page if page is not None else qs
        variant_ids = [v.id for v in variants]

        window_start = timezone.localdate() - timedelta(days=self.INVENTORY_SALES_WINDOW_DAYS - 1)
        units_sold_by_variant = {
            row['variant_id']: row['units']
            for row in OrderItem.objects.filter(
                variant_id__in=variant_ids,
                product__vendor_id__in=vendor_ids,
                order__created_at__date__gte=window_start,
            ).exclude(status=OrderStatus.CANCELLED).values('variant_id').annotate(units=Sum('quantity'))
        }

        rows = []
        for v in variants:
            units_sold = units_sold_by_variant.get(v.id, 0)
            avg_monthly_sales = round(units_sold / 3.0, 1)
            if v.stock == 0:
                months_remaining = 0
            elif avg_monthly_sales > 0:
                months_remaining = round(v.stock / avg_monthly_sales, 1)
            else:
                months_remaining = None

            if v.stock == 0:
                stock_status = 'out'
            elif v.stock < self.LOW_STOCK_THRESHOLD:
                stock_status = 'low'
            else:
                stock_status = 'ok'

            details = []
            if v.size:
                details.append(f"Taille: {v.size}")
            if v.color:
                details.append(f"Couleur: {v.color}")
            if not details:
                attr_summary = v.attribute_summary()
                if attr_summary:
                    details.append(attr_summary)

            rows.append({
                'pkId': str(v.id),
                'product_pkId': str(v.product_id),
                'product_slug': v.product.slug,
                'product_name': v.product.name,
                'product_image': (
                    request.build_absolute_uri(v.image.url) if self._has_real_image(v.image)
                    else request.build_absolute_uri(v.product.image.url) if self._has_real_image(v.product.image)
                    else None
                ),
                'sku': v.sku or '',
                'variant_details': ", ".join(details),
                'stock': v.stock,
                'price': float(v.price),
                'avg_monthly_sales': avg_monthly_sales,
                'months_remaining': months_remaining,
                'stock_value': float(v.stock * v.price),
                'stock_status': stock_status,
            })

        if page is not None:
            response = self.get_paginated_response(rows)
            response.data['summary'] = summary
            return response
        return Response({'results': rows, 'summary': summary})

    MAX_GENERATED_VARIANTS = 150

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def generate_variants(self, request, slug=None):
        """Create one ProductVariant per combination of the given attribute values
        (the cartesian product), skipping combinations that already exist as a
        variant. Body: {"attribute_value_ids": [[id, id, ...], [id, id, ...], ...]}
        — one inner list per attribute.
        """
        product = self.get_object()
        if product.vendor:
            self._check_vendor_ownership(product.vendor)
        elif not request.user.is_staff:
            raise PermissionDenied("Vous n'êtes pas autorisé à modifier ce produit.")

        groups = request.data.get("attribute_value_ids") or []
        if not isinstance(groups, list) or not groups or any(not g for g in groups):
            return Response(
                {"error": "Sélectionnez au moins une valeur pour chaque attribut."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        value_groups = []
        for group in groups:
            values = list(ProductAttributeValue.objects.filter(id__in=group))
            if not values:
                return Response({"error": "Valeurs d'attribut invalides."}, status=status.HTTP_400_BAD_REQUEST)
            value_groups.append(values)

        combinations = list(cartesian_product(*value_groups))
        if len(combinations) > self.MAX_GENERATED_VARIANTS:
            return Response(
                {"error": f"Trop de combinaisons ({len(combinations)}). Maximum {self.MAX_GENERATED_VARIANTS}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing_combos = set()
        for variant in product.variants.prefetch_related("attribute_values"):
            combo = frozenset(v.id for v in variant.attribute_values.all())
            if combo:
                existing_combos.add(combo)

        created = []
        for combo in combinations:
            combo_ids = frozenset(v.id for v in combo)
            if combo_ids in existing_combos:
                continue
            variant = ProductVariant.objects.create(product=product, price=0, stock=0)
            variant.attribute_values.set(combo)
            created.append(variant)
            existing_combos.add(combo_ids)

        if product.product_type != "VARIABLE":
            product.product_type = "VARIABLE"
            product.save(update_fields=["product_type"])

        # NOT product.variants.all() — get_object() prefetches variants when
        # fetching `product`, and a bare .all() reuses that stale cache rather
        # than seeing the ones just created above in this same request.
        fresh_variants = ProductVariant.objects.filter(product=product).prefetch_related("attribute_values")
        serializer = ProductVariantSerializer(fresh_variants, many=True, context={"request": request})
        return Response({"created": len(created), "variants": serializer.data})

class ProductVariantViewSet(viewsets.ModelViewSet):
    serializer_class = ProductVariantSerializer
    permission_classes = [IsProductVendorStaffOrReadOnly]

    def get_queryset(self):
        queryset = ProductVariant.objects.select_related('product', 'product__vendor').prefetch_related('attribute_values')
        user = self.request.user
        if user.is_authenticated:
            if user.is_staff:
                return queryset
            return queryset.filter(Q(is_active=True) | Q(product__vendor__staff__user=user)).distinct()
        return queryset.filter(is_active=True)

    def _check_vendor_ownership(self, vendor):
        user = self.request.user
        if vendor and (user.is_staff or VendorStaff.objects.filter(vendor=vendor, user=user).exists()):
            return
        raise PermissionDenied("Vous n'êtes pas autorisé à modifier cette variante.")

    def perform_create(self, serializer):
        product_id = self.request.data.get("product_pkId")
        product = get_object_or_404(Product, pk=product_id) if product_id else None
        if not product:
            raise PermissionDenied("product_pkId est requis.")
        self._check_vendor_ownership(product.vendor)
        serializer.save(product=product)

    def perform_update(self, serializer):
        self._check_vendor_ownership(serializer.instance.product.vendor)
        serializer.save()

    def perform_destroy(self, instance):
        self._check_vendor_ownership(instance.product.vendor)
        instance.delete()

class ProductImageViewSet(viewsets.ModelViewSet):
    serializer_class = ProductImageSerializer
    permission_classes = [IsProductVendorStaffOrReadOnly]

    def get_queryset(self):
        return ProductImage.objects.select_related('product', 'product__vendor')

    def _check_vendor_ownership(self, vendor):
        user = self.request.user
        if vendor and (user.is_staff or VendorStaff.objects.filter(vendor=vendor, user=user).exists()):
            return
        raise PermissionDenied("Vous n'êtes pas autorisé à modifier ces images.")

    def perform_create(self, serializer):
        product_id = self.request.data.get("product_pkId")
        product = get_object_or_404(Product, pk=product_id) if product_id else None
        if not product:
            raise PermissionDenied("product_pkId est requis.")
        self._check_vendor_ownership(product.vendor)
        image = serializer.save(product=product)
        # First gallery image becomes the product's cover/thumbnail too, since
        # every existing frontend read of product.image expects one to exist.
        is_first = not product.images.exclude(pk=image.pk).exists()
        if is_first and (not product.image or product.image.name in ("/product-default.png", "product-default.png", "")):
            product.image = image.image
            product.save(update_fields=["image"])

    def perform_update(self, serializer):
        self._check_vendor_ownership(serializer.instance.product.vendor)
        serializer.save()

    def perform_destroy(self, instance):
        self._check_vendor_ownership(instance.product.vendor)
        instance.delete()


class ProductVideoViewSet(viewsets.ModelViewSet):
    serializer_class = ProductVideoSerializer
    permission_classes = [IsProductVendorStaffOrReadOnly]
    MAX_VIDEOS_PER_PRODUCT = 5

    def get_queryset(self):
        return ProductVideo.objects.select_related('product', 'product__vendor')

    def _check_vendor_ownership(self, vendor):
        user = self.request.user
        if vendor and (user.is_staff or VendorStaff.objects.filter(vendor=vendor, user=user).exists()):
            return
        raise PermissionDenied("Vous n'êtes pas autorisé à modifier ces vidéos.")

    def perform_create(self, serializer):
        product_id = self.request.data.get("product_pkId")
        product = get_object_or_404(Product, pk=product_id) if product_id else None
        if not product:
            raise PermissionDenied("product_pkId est requis.")
        self._check_vendor_ownership(product.vendor)
        if product.videos.count() >= self.MAX_VIDEOS_PER_PRODUCT:
            raise ValidationError(f"Maximum {self.MAX_VIDEOS_PER_PRODUCT} vidéos par produit.")
        serializer.save(product=product)

    def perform_update(self, serializer):
        self._check_vendor_ownership(serializer.instance.product.vendor)
        serializer.save()

    def perform_destroy(self, instance):
        self._check_vendor_ownership(instance.product.vendor)
        instance.delete()


class UnitViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Unit.objects.all()
    serializer_class = UnitSerializer
    permission_classes = [AllowAny]
    pagination_class = None

class ProductAttributeViewSet(viewsets.ModelViewSet):
    queryset = ProductAttribute.objects.prefetch_related('values')
    serializer_class = ProductAttributeSerializer
    permission_classes = [IsVendorForCreateElseAdmin]
    pagination_class = None

class ProductAttributeValueViewSet(viewsets.ModelViewSet):
    queryset = ProductAttributeValue.objects.select_related('attribute')
    serializer_class = ProductAttributeValueSerializer
    permission_classes = [IsVendorForCreateElseAdmin]
    pagination_class = None

class GammeDeProduitViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = GammeDeProduit.objects.filter(is_active=True)
    serializer_class = GammeDeProduitSerializer
    lookup_field = 'slug'
    search_fields = ['name', 'description']


class CartViewSet(viewsets.ModelViewSet):
    serializer_class = CartSerializer
    permission_classes = [AllowAny]
    
    def get_queryset(self):
        if self.request.user.is_authenticated:
            return Cart.objects.filter(user=self.request.user)
        else:
            session_key = self.request.session.session_key
            if not session_key:
                self.request.session.create()
                session_key = self.request.session.session_key
            return Cart.objects.filter(session_key=session_key)
        
    def get_cart(self):
        print("🔑 Incoming Session Key:", self.request.session.session_key)
        print("🔑 Session exists:", self.request.session.exists(self.request.session.session_key))
        print("🔑 User authenticated:", self.request.user.is_authenticated)
        
        # Log headers for debugging
        print("🔑 Headers:", dict(self.request.headers))
        
        if self.request.user.is_authenticated:
            cart, created = Cart.objects.get_or_create(user=self.request.user)
            print(f"🛒 User Cart: {'created' if created else 'retrieved'}")
        else:
            session_key = self.request.session.session_key
            if not session_key or not self.request.session.exists(session_key):
                print("❌ No valid session found! Creating new session...")
                self.request.session.create()
                session_key = self.request.session.session_key
                print(f"✅ New Session Key Created: {session_key}")
            
            cart, created = Cart.objects.get_or_create(session_key=session_key)
            print(f"🛒 Session Cart: {'created' if created else 'retrieved'} ID: {cart.id}")
            
        return cart
    
    @action(detail=False, methods=['get'])
    def current(self, request):
        """Get current cart"""
        cart = self.get_cart()
        serializer = self.get_serializer(cart)
        return Response(serializer.data)
    
    
    @action(detail=False, methods=['post'])
    def add_item(self, request):
        """Add item to cart"""
        cart = self.get_cart()
        product_id = request.data.get('product_id')
        variant_id = request.data.get('variant_id')
        quantity = int(request.data.get('quantity', 1))
        
        try:
            product = Product.objects.get(id=product_id, is_active=True)
            variant = None
            
            # Only fetch variant if an ID is provided
            if variant_id:
                variant = ProductVariant.objects.get(id=variant_id, is_active=True)
            
            # --- STOCK CHECK (UPDATED) ---
            if variant:
                if variant.stock < quantity:
                    return Response(
                        {'error': f'Stock insuffisant pour {product.name}. Disponible: {variant.stock}'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
            else:
                # Simple Product Stock Check
                if product.stock < quantity:
                     return Response(
                        {'error': f'Stock insuffisant pour {product.name}. Disponible: {product.stock}'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
            
            # Get or create cart item
            cart_item, created = CartItem.objects.get_or_create(
                cart=cart,
                product=product,
                variant=variant, 
                defaults={'quantity': quantity}
            )
            
            if not created:
                # Update quantity if item already exists
                new_quantity = cart_item.quantity + quantity
                
                # --- STOCK CHECK FOR UPDATE (UPDATED) ---
                if variant:
                    if variant.stock < new_quantity:
                        return Response(
                            {'error': f'Stock insuffisant. Disponible: {variant.stock}'},
                            status=status.HTTP_400_BAD_REQUEST
                        )
                else:
                    if product.stock < new_quantity:
                        return Response(
                            {'error': f'Stock insuffisant. Disponible: {product.stock}'},
                            status=status.HTTP_400_BAD_REQUEST
                        )
                
                cart_item.quantity = new_quantity
                cart_item.save()
            
            serializer = self.get_serializer(cart)
            return Response(serializer.data)
            
        except Product.DoesNotExist:
            return Response({'error': 'Produit introuvable'}, status=status.HTTP_404_NOT_FOUND)
        except ProductVariant.DoesNotExist:
            return Response({'error': 'Variante introuvable'}, status=status.HTTP_404_NOT_FOUND)
    
    @action(detail=False, methods=['post'])
    def update_item(self, request):
        """Update cart item quantity"""
        cart = self.get_cart()
        item_id = request.data.get('item_id')
        quantity = int(request.data.get('quantity', 1))
        
        try:
            cart_item = CartItem.objects.get(id=item_id, cart=cart)
            
            # --- STOCK CHECK (UPDATED) ---
            if cart_item.variant:
                if cart_item.variant.stock < quantity:
                    return Response(
                        {'error': f'Stock insuffisant. Disponible: {cart_item.variant.stock}'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
            else:
                # Simple Product Stock Check
                if cart_item.product.stock < quantity:
                     return Response(
                        {'error': f'Stock insuffisant. Disponible: {cart_item.product.stock}'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
            
            cart_item.quantity = quantity
            cart_item.save()
            
            serializer = self.get_serializer(cart)
            return Response(serializer.data)
            
        except CartItem.DoesNotExist:
            return Response({'error': 'Article introuvable'}, status=status.HTTP_404_NOT_FOUND)


class OrderViewSet(viewsets.ModelViewSet):
    serializer_class = OrderSerializer
    permission_classes = [IsOrderParticipant]
    lookup_field = 'order_number'

    def get_queryset(self):
        base = Order.objects.select_related('user').prefetch_related(
            'items__product__vendor', 'items__variant'
        )
        # retrieve is deliberately unfiltered here: DRF's get_object() calls
        # get_queryset() before check_object_permissions(), so filtering out
        # other users' orders here would 404 a guest's own just-placed order
        # before IsOrderParticipant ever gets a say. The object-level check
        # (order_number as bearer token, or real ownership) does the gating.
        if self.action == 'retrieve':
            return base
        user = self.request.user
        if not user.is_authenticated:
            return Order.objects.none()
        if user.is_staff:
            return base
        return base.filter(user=user)

    def retrieve(self, request, *args, **kwargs):
        order = self.get_object()
        user = request.user
        is_owner_or_staff = user.is_authenticated and (user.is_staff or order.user_id == user.id)
        if is_owner_or_staff or not user.is_authenticated:
            serializer = OrderSerializer(order, context={'request': request})
        else:
            vendor_ids = set(
                Vendor.objects.filter(
                    staff__user=user, products__order_items__order=order
                ).values_list('id', flat=True)
            )
            if not vendor_ids:
                raise PermissionDenied("Vous n'avez pas accès à cette commande.")
            serializer = VendorOrderSerializer(
                order, context={'request': request, 'vendor_ids': vendor_ids}
            )
        return Response(serializer.data)

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def mine(self, request):
        """Orders containing at least one of the requesting user's vendor(s)'
        products, with items pre-filtered to just those vendors' own lines."""
        vendor_ids = set(
            Vendor.objects.filter(staff__user=request.user).values_list('id', flat=True)
        )
        orders = Order.objects.filter(items__product__vendor_id__in=vendor_ids).distinct() \
            .select_related('user').prefetch_related('items__product__vendor', 'items__variant') \
            .order_by('-created_at')
        page = self.paginate_queryset(orders)
        serializer = VendorOrderSerializer(
            page if page is not None else orders, many=True,
            context={'request': request, 'vendor_ids': vendor_ids},
        )
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)

    @staticmethod
    def _period_metrics(items):
        """Aggregate one OrderItem queryset (already vendor- and date-scoped)
        into the dashboard's KPI set. Shared by the current-period and
        previous-period (trend comparison) computations below."""
        total_orders = items.values('order_id').distinct().count()
        total_revenue = items.aggregate(total=Sum('line_total'))['total'] or 0
        pending_orders = items.filter(status=OrderStatus.PENDING).values('order_id').distinct().count()
        average_order_value = (total_revenue / total_orders) if total_orders else 0

        # Guest checkout is the norm here, so customer_phone (required at
        # order creation) is the only reliable per-customer identifier. Known
        # limitation: the same person using two phone numbers counts twice —
        # not fixable without a real customer-identity system, out of scope.
        total_customers = (
            items.exclude(order__customer_phone='')
            .values('order__customer_phone').distinct().count()
        )

        total_returns = (
            items.filter(status=OrderStatus.REFUNDED).aggregate(total=Sum('line_total'))['total'] or 0
        )

        # Order.discount/tax/shipping_cost are whole-order fields, but one
        # Order can span multiple vendors — so give this vendor a
        # proportional share of each, based on its share of that order's
        # subtotal. Two queries total, independent of vendor count per order.
        vendor_totals = items.values('order_id').annotate(vendor_line_total=Sum('line_total'))
        vendor_line_total_by_order = {r['order_id']: r['vendor_line_total'] for r in vendor_totals}
        order_financials = Order.objects.filter(id__in=vendor_line_total_by_order.keys()).values(
            'id', 'subtotal', 'discount', 'tax', 'shipping_cost'
        )
        total_discounts = total_tax = total_shipping = 0
        for row in order_financials:
            subtotal = row['subtotal']
            if not subtotal:
                continue
            share = vendor_line_total_by_order[row['id']] / subtotal
            total_discounts += row['discount'] * share
            total_tax += row['tax'] * share
            total_shipping += row['shipping_cost'] * share

        status_breakdown = [
            {
                'status': row['status'],
                'status_display': OrderStatus(row['status']).label,
                'count': row['count'],
            }
            for row in items.values('status').annotate(count=Count('id')).order_by('status')
        ]

        return {
            'total_orders': total_orders,
            'total_revenue': total_revenue,
            'pending_orders': pending_orders,
            'average_order_value': average_order_value,
            'total_customers': total_customers,
            'total_discounts': total_discounts,
            'total_tax': total_tax,
            'total_shipping': total_shipping,
            'total_returns': total_returns,
            'status_breakdown': status_breakdown,
        }

    @staticmethod
    def _change_pct(current, previous):
        if not previous:
            return None
        return round((current - previous) / previous * 100, 1)

    @staticmethod
    def _capped_breakdown(rows, key, limit=8):
        top = rows[:limit]
        rest = rows[limit:]
        result = [
            {'label': row[key] or 'Non renseigné', 'revenue': row['revenue']}
            for row in top
        ]
        if rest:
            result.append({'label': 'Autres', 'revenue': sum(row['revenue'] for row in rest)})
        return result

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def stats(self, request):
        """Vendor-scoped order/sales stats for the dashboard. An Order can span
        multiple vendors (no vendor field on Order itself), so everything here
        is computed from OrderItem — filtered to this vendor's own products
        and own per-item statuses, never Order.status/Order.total directly."""
        vendor_ids = set(
            Vendor.objects.filter(staff__user=request.user).values_list('id', flat=True)
        )
        today = timezone.localdate()
        range_param = request.query_params.get('range')
        all_time = range_param == 'all'

        if all_time:
            start_date, end_date = None, None
        else:
            end_date = today
            start_param = request.query_params.get('start_date')
            if start_param:
                try:
                    start_date = date.fromisoformat(start_param)
                except ValueError:
                    start_date = today - timedelta(days=29)
            else:
                try:
                    days = int(request.query_params.get('days', 30))
                except (TypeError, ValueError):
                    days = 30
                start_date = today - timedelta(days=max(days, 1) - 1)

        base_items = OrderItem.objects.filter(
            product__vendor_id__in=vendor_ids
        ).exclude(status=OrderStatus.CANCELLED)

        if all_time:
            items = base_items
        else:
            items = base_items.filter(
                order__created_at__date__gte=start_date,
                order__created_at__date__lte=end_date,
            )

        metrics = self._period_metrics(items)

        trends = None
        if not all_time:
            length_days = (end_date - start_date).days + 1
            prev_end = start_date - timedelta(days=1)
            prev_start = prev_end - timedelta(days=length_days - 1)
            prev_items = base_items.filter(
                order__created_at__date__gte=prev_start,
                order__created_at__date__lte=prev_end,
            )
            prev_metrics = self._period_metrics(prev_items)
            trends = {
                key: {'change_pct': self._change_pct(metrics[key], prev_metrics[key])}
                for key in (
                    'total_orders', 'total_revenue', 'average_order_value', 'total_customers',
                    'total_discounts', 'total_tax', 'total_returns', 'total_shipping',
                )
            }

        daily_rows = {
            row['day']: row
            for row in items.annotate(day=TruncDate('order__created_at'))
                .values('day')
                .annotate(
                    order_count=Count('order_id', distinct=True),
                    revenue=Sum('line_total'),
                    customer_count=Count('order__customer_phone', distinct=True),
                )
                .order_by('day')
        }
        if all_time:
            daily = [
                {
                    'date': day.isoformat(),
                    'order_count': row['order_count'],
                    'revenue': row['revenue'],
                    'customer_count': row['customer_count'],
                }
                for day, row in sorted(daily_rows.items())
            ]
            real_dates = list(daily_rows.keys())
            response_start = min(real_dates).isoformat() if real_dates else None
            response_end = max(real_dates).isoformat() if real_dates else None
        else:
            daily = []
            cursor = start_date
            while cursor <= end_date:
                row = daily_rows.get(cursor)
                daily.append({
                    'date': cursor.isoformat(),
                    'order_count': row['order_count'] if row else 0,
                    'revenue': row['revenue'] if row else 0,
                    'customer_count': row['customer_count'] if row else 0,
                })
                cursor += timedelta(days=1)
            response_start = start_date.isoformat()
            response_end = end_date.isoformat()

        by_quartier = self._capped_breakdown(
            list(
                items.values('order__shipping_quartier')
                .annotate(revenue=Sum('line_total')).order_by('-revenue')
            ),
            'order__shipping_quartier',
        )
        by_category = self._capped_breakdown(
            list(
                items.values('product__category__name')
                .annotate(revenue=Sum('line_total')).order_by('-revenue')
            ),
            'product__category__name',
        )

        return Response({
            'start_date': response_start,
            'end_date': response_end,
            **metrics,
            'daily': daily,
            'by_quartier': by_quartier,
            'by_category': by_category,
            'trends': trends,
        })

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        """Create order from frontend cart data (no backend cart required)"""
        
        # 1. Validate required fields
        required_fields = ['customer_name', 'customer_phone', 'payment_method', 'items']
        for field in required_fields:
            if field not in request.data:
                return Response(
                    {'error': f'Le champ {field} est requis'}, 
                    status=status.HTTP_400_BAD_REQUEST
                )
        
        # 2. Get items from request
        items_data = request.data.get('items', [])
        if not items_data:
            return Response(
                {'error': 'Panier vide'}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 3. Validate payment method
        payment_method = request.data.get('payment_method')
        valid_methods = ['CASH', 'ORANGE_MONEY', 'WAVE', 'FREEMONEY']
        if payment_method not in valid_methods:
            return Response(
                {'error': 'Mode de paiement invalide'}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 4. Create Order Object (without user if not authenticated)
        order = Order.objects.create(
            user=request.user if request.user.is_authenticated else None,
            customer_name=request.data.get('customer_name'),
            customer_phone=request.data.get('customer_phone'),
            customer_email=request.data.get('customer_email', ''),
            shipping_address=request.data.get('shipping_address', 'À confirmer'),
            shipping_city=request.data.get('shipping_city', 'Dakar'),
            shipping_region=request.data.get('shipping_region', 'Dakar'),
            shipping_quartier=request.data.get('shipping_quartier', ''),
            payment_method=payment_method,
            notes=request.data.get('notes', ''),
            subtotal=request.data.get('subtotal', 0),
            shipping_cost=request.data.get('shipping_cost', 0),
            total=request.data.get('total', 0),
        )
        
        # 5. Process Items from frontend
        errors = []
        processed_items = []
        
        for item_data in items_data:
            product_id = item_data.get('product_id')
            variant_id = item_data.get('variant_id')
            quantity = int(item_data.get('quantity', 1))
            price = float(item_data.get('price', 0))
            
            try:
                # Get product with lock to prevent race conditions
                product = Product.objects.select_for_update().get(
                    id=product_id, 
                    is_active=True
                )
                
                variant = None
                if variant_id:
                    variant = ProductVariant.objects.select_for_update().get(
                        id=variant_id, 
                        is_active=True
                    )
                
                # Stock check
                if variant:
                    if variant.stock < quantity:
                        errors.append(f"Stock insuffisant pour {product.name} (variante)")
                        continue
                    
                    # Decrease stock
                    variant.stock -= quantity
                    variant.save()
                    
                else:
                    if product.stock < quantity:
                        errors.append(f"Stock insuffisant pour {product.name}")
                        continue
                    
                    # Decrease stock
                    product.stock -= quantity
                    product.save()
                
                # Create order item
                order_item = OrderItem.objects.create(
                    order=order,
                    product=product,
                    variant=variant,
                    unit_price=price,
                    quantity=quantity
                )
                
                processed_items.append({
                    'id': str(order_item.id),
                    'product_id': str(product.id),
                    'name': product.name,
                    'quantity': quantity
                })
                
            except Product.DoesNotExist:
                errors.append(f"Produit introuvable: {product_id}")
            except ProductVariant.DoesNotExist:
                errors.append(f"Variante introuvable: {variant_id}")
            except Exception as e:
                errors.append(f"Erreur lors du traitement: {str(e)}")
        
        # 6. If all items failed, rollback and return error
        if not processed_items:
            transaction.set_rollback(True)
            return Response(
                {
                    'error': 'Aucun article n\'a pu être commandé',
                    'details': errors
                }, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 7. Calculate totals if not provided
        if not order.subtotal:
            order.calculate_totals()
        else:
            order.save()

        # 4. 🔥 ENVOI DE LA NOTIFICATION WHATSAPP 🔥
        try:
            whatsapp_sent = whatsapp_service.send_new_order_notification(order)
            if whatsapp_sent:
                logger.info(f"WhatsApp notification sent successfully for order {order.order_number}")
            else:
                logger.warning(f"WhatsApp notification failed for order {order.order_number}")
        except Exception as e:
            logger.error(f"Error sending WhatsApp notification: {str(e)}")
                # Ne pas bloquer la réponse même si WhatsApp échoue
        
        # 8. Return success response with warnings if any
        response_data = OrderSerializer(order).data
        if errors:
            response_data['warnings'] = errors
            
        return Response(response_data, status=status.HTTP_201_CREATED)


def _restock_item(item):
    if item.variant:
        item.variant.stock += item.quantity
        item.variant.save(update_fields=['stock'])
    else:
        item.product.stock = (item.product.stock or 0) + item.quantity
        item.product.save(update_fields=['stock'])


def _consume_stock_for_item(item):
    """Re-decrement stock when an item leaves CANCELLED for an active status.
    Mirrors the checkout-time stock check in OrderViewSet.create."""
    if item.variant:
        variant = ProductVariant.objects.select_for_update().get(pk=item.variant_id)
        if variant.stock < item.quantity:
            raise ValidationError(f"Stock insuffisant pour {item.product_name}")
        variant.stock -= item.quantity
        variant.save(update_fields=['stock'])
    else:
        product = Product.objects.select_for_update().get(pk=item.product_id)
        if product.stock < item.quantity:
            raise ValidationError(f"Stock insuffisant pour {item.product_name}")
        product.stock -= item.quantity
        product.save(update_fields=['stock'])


class OrderItemViewSet(mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """PATCH-only: a vendor updates the fulfillment status of their own line
    items. No list action — items are only ever discovered via
    OrderViewSet.mine/retrieve, never enumerable directly here."""
    queryset = OrderItem.objects.select_related('order', 'product', 'product__vendor', 'variant')
    serializer_class = OrderItemStatusSerializer
    permission_classes = [IsOrderItemVendorStaffOrAdmin]
    http_method_names = ['patch', 'options']
    lookup_field = 'pk'

    @transaction.atomic
    def perform_update(self, serializer):
        item = serializer.instance
        old_status = item.status
        instance = serializer.save()
        new_status = instance.status
        if new_status == OrderStatus.CANCELLED and old_status != OrderStatus.CANCELLED:
            _restock_item(instance)
        elif old_status == OrderStatus.CANCELLED and new_status != OrderStatus.CANCELLED:
            _consume_stock_for_item(instance)
        instance.order.sync_status_from_items()


@api_view(['POST'])
def validate_stock(request):
    """
    Validate stock for a single product/variant
    No session, no cart creation - just pure stock validation
    """
    product_id = request.data.get('product_id')
    variant_id = request.data.get('variant_id')
    quantity = int(request.data.get('quantity', 1))
    
    try:
        product = Product.objects.get(id=product_id, is_active=True)
        
        if variant_id:
            variant = ProductVariant.objects.get(id=variant_id, is_active=True)
            if variant.stock < quantity:
                return Response({
                    'error': f'Stock insuffisant. Disponible: {variant.stock}',
                    'available': variant.stock
                }, status=400)
            return Response({
                'valid': True,
                'stock': variant.stock,
                'price': str(variant.promo_price or variant.price)
            })
        else:
            if product.stock < quantity:
                return Response({
                    'error': f'Stock insuffisant. Disponible: {product.stock}',
                    'available': product.stock
                }, status=400)
            return Response({
                'valid': True,
                'stock': product.stock,
                'price': str(product.min_price)
            })
            
    except Product.DoesNotExist:
        return Response({'error': 'Produit introuvable'}, status=404)
    except ProductVariant.DoesNotExist:
        return Response({'error': 'Variante introuvable'}, status=404)

@api_view(['POST'])
def validate_cart_stock(request):
    """
    Validate all items in cart before checkout
    """
    items = request.data.get('items', [])
    errors = []
    
    for item in items:
        product_id = item.get('product_id')
        variant_id = item.get('variant_id')
        quantity = int(item.get('quantity', 1))
        
        try:
            product = Product.objects.get(id=product_id, is_active=True)
            
            if variant_id:
                variant = ProductVariant.objects.get(id=variant_id, is_active=True)
                if variant.stock < quantity:
                    errors.append({
                        'product_id': product_id,
                        'variant_id': variant_id,
                        'name': product.name,
                        'variant_display': f"{variant.size} {variant.color}" if variant.size or variant.color else None,
                        'available': variant.stock,
                        'requested': quantity
                    })
            else:
                if product.stock < quantity:
                    errors.append({
                        'product_id': product_id,
                        'name': product.name,
                        'available': product.stock,
                        'requested': quantity
                    })
                    
        except (Product.DoesNotExist, ProductVariant.DoesNotExist):
            errors.append({
                'product_id': product_id,
                'error': 'Produit non disponible'
            })
    
    if errors:
        return Response({
            'valid': False,
            'errors': errors
        }, status=400)
    
    return Response({'valid': True})
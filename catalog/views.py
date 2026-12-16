import json
from decimal import Decimal
from itertools import product as cartesian_product

from django.conf import settings
from rest_framework import viewsets
from rest_framework.filters import SearchFilter, OrderingFilter
from rest_framework.decorators import api_view
from rest_framework.response import Response
from django.http import JsonResponse
from rest_framework import status
from django.shortcuts import get_object_or_404
from .models import (
    Category, Product, ProductVariant, Location, normalize_barcode,
    Fournisseur, GammeDeProduit, Cart, CartItem, Order, OrderItem, OrderStatus,
    OrderChannel, PaymentMethod, PaymentStatus,
    Unit, ProductAttribute, ProductAttributeValue, ProductImage, ProductVideo,
    Expense, ExpenseCategory, MarketingImage,
)
from .serializers import (
    CategorySerializer,
    ProductSerializer,
    ProductVariantSerializer,
    FournisseurSerializer,
    GammeDeProduitSerializer,
    GammeSelfSerializer,
    GammePublicSerializer,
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
    ProductSuggestionSerializer,
    LocationSerializer,
    ExpenseSerializer,
    MarketingImageSerializer,
)
from .permissions import (
    IsProductVendorStaffOrReadOnly,
    IsVendorForCreateElseAdmin,
    IsAdminOrReadOnly,
    IsOrderParticipant,
    IsOrderItemVendorStaffOrAdmin,
)
from rest_framework import mixins
from vendors.access import VendorPermission, my_vendor_ids, permitted_vendor_ids, require_vendor_access
from .services.vendor_notifications import notify_new_order
from .services import import_products
from vendors.models import Vendor, VendorStaff
from vendors.entitlements import check_limit, require_feature, used_count
from django.db.models import Q, Count, Min, Max, Sum, F
from django.db.models.deletion import ProtectedError
from django.db.models.functions import Coalesce, TruncDate
from django.utils import timezone
from datetime import timedelta, date
from rest_framework.pagination import PageNumberPagination
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from catalog.services.whatsapp import whatsapp_service
from catalog.services import inventory
from catalog.services import delivery as delivery_svc
from catalog.services import wave as wave_svc
from django.core.exceptions import ValidationError as DjangoValidationError
from catalog.services.shipping import available_zones, compute_shipping, zone_is_served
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
    queryset = Category.objects.all().order_by('level', 'name')
    serializer_class = CategorySerializer
    permission_classes = [IsAdminOrReadOnly]

    @action(detail=False, methods=['get'])
    def tree(self, request):
        """Full nested category tree. Staff see inactive nodes too; everyone
        else sees only active ones — for the /gestion category manager."""
        include_inactive = bool(request.user and request.user.is_staff)
        qs = Category.objects.all() if include_inactive else Category.objects.filter(is_active=True)
        qs = qs.select_related('parent').prefetch_related('products').order_by('name')

        by_parent = {}
        counts = {}
        for c in qs:
            by_parent.setdefault(c.parent_id, []).append(c)
            counts[c.id] = c.products.count()

        def build(parent_id):
            out = []
            for c in by_parent.get(parent_id, []):
                out.append({
                    'pkId': str(c.id),
                    'name': c.name,
                    'slug': c.slug,
                    'image': request.build_absolute_uri(c.image.url) if c.image else None,
                    'is_active': c.is_active,
                    'level': c.level,
                    'product_count': counts.get(c.id, 0),
                    'children': build(c.id),
                })
            return out

        return Response(build(None))


class LocationViewSet(viewsets.ModelViewSet):
    """A vendor's own storage-layout tree (locations + sub-locations), used
    to tag where a product variant physically sits. Vendor-scoped, unlike
    Category — every vendor manages their own independent tree."""
    serializer_class = LocationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Location.objects.filter(
            vendor_id__in=my_vendor_ids(self.request.user)
        ).select_related('parent').distinct()

    def _vendor_from_request(self, data):
        vendor_id = data.get('vendor')
        if not vendor_id:
            raise ValidationError({'vendor': 'Ce champ est requis.'})
        vendor = get_object_or_404(Vendor, pk=vendor_id)
        require_vendor_access(self.request.user, vendor, VendorPermission.PRODUCTS)
        return vendor

    def perform_create(self, serializer):
        vendor = self._vendor_from_request(self.request.data)
        if not serializer.validated_data.get("parent_pkId"):
            check_limit(vendor, "stock_locations", used_count(vendor, "stock_locations"))
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        require_vendor_access(self.request.user, serializer.instance.vendor, VendorPermission.PRODUCTS)
        serializer.save()

    def perform_destroy(self, instance):
        require_vendor_access(self.request.user, instance.vendor, VendorPermission.PRODUCTS)
        if instance.children.exists():
            raise ValidationError("Supprimez d'abord les sous-emplacements de cet emplacement.")
        variant_count = instance.variants.count()
        if variant_count:
            raise ValidationError(
                f"Réaffectez d'abord les {variant_count} article(s) actuellement dans cet emplacement."
            )
        instance.delete()

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def tree(self, request):
        """?vendor=<id>&parent=<id, optional> -> {parent, children} of the
        given node (or root-level locations if no parent) — lazy per-level
        fetch, same idiom as category_tree_view."""
        vendor_id = request.query_params.get('vendor')
        vendor = get_object_or_404(Vendor, pk=vendor_id)
        require_vendor_access(request.user, vendor, VendorPermission.PRODUCTS)

        parent_id = request.query_params.get('parent')
        if parent_id:
            parent = get_object_or_404(Location, pk=parent_id, vendor=vendor)
            children = parent.children.select_related('parent').order_by('name')
            return Response({
                'parent': LocationSerializer(parent).data,
                'children': LocationSerializer(children, many=True).data,
            })
        roots = Location.objects.filter(vendor=vendor, parent=None).select_related('parent').order_by('name')
        return Response({'parent': None, 'children': LocationSerializer(roots, many=True).data})

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def flat(self, request):
        """?vendor=<id> -> every one of the vendor's locations, flat — for
        the variant-assignment picker's client-side indentation."""
        vendor_id = request.query_params.get('vendor')
        vendor = get_object_or_404(Vendor, pk=vendor_id)
        require_vendor_access(request.user, vendor, VendorPermission.PRODUCTS)
        locations = Location.objects.filter(vendor=vendor).select_related('parent').order_by('name')
        return Response(LocationSerializer(locations, many=True).data)


class ExpenseViewSet(viewsets.ModelViewSet):
    """A vendor's own expense ledger — rent, utilities, salaries, etc.
    Recurring rows are templates (see Expense model docstring); the actual
    dated spend for each period is generated by the generate_recurring_
    expenses cron command, not by this API."""
    serializer_class = ExpenseSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Expense.objects.select_related('staff_member__user').filter(
            vendor_id__in=my_vendor_ids(self.request.user)
        ).distinct()
        vendor_id = self.request.query_params.get('vendor')
        if vendor_id:
            qs = qs.filter(vendor_id=vendor_id)
        return qs

    def _vendor_from_request(self, data):
        vendor_id = data.get('vendor')
        if not vendor_id:
            raise ValidationError({'vendor': 'Ce champ est requis.'})
        vendor = get_object_or_404(Vendor, pk=vendor_id)
        require_vendor_access(self.request.user, vendor, VendorPermission.EXPENSES)
        return vendor

    def perform_create(self, serializer):
        from .models import ExpenseRecurrence
        from .services.expenses import generate_due_occurrences_for

        vendor = self._vendor_from_request(self.request.data)
        require_feature(vendor, "expenses")
        instance = serializer.save(vendor=vendor)
        # A brand-new recurring template whose first due date is already
        # today (or earlier) shouldn't wait for the next cron run to show
        # up in the vendor's totals — generate its first occurrence(s) now.
        if instance.recurrence != ExpenseRecurrence.NONE and instance.next_due_date:
            generate_due_occurrences_for(instance)

    def perform_update(self, serializer):
        require_vendor_access(self.request.user, serializer.instance.vendor, VendorPermission.EXPENSES)
        require_feature(serializer.instance.vendor, "expenses")
        serializer.save()

    def perform_destroy(self, instance):
        require_vendor_access(self.request.user, instance.vendor, VendorPermission.EXPENSES)
        instance.delete()

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def summary(self, request):
        """?vendor=<id> -> this month's total spend, split by category and by
        fixed/variable nature, plus a net-margin estimate against this
        month's gross revenue (same 'committed sale' rule as sales_summary),
        and the count of active recurring templates — powers the Dépenses
        page's KPI cards and donut chart."""
        vendor_id = request.query_params.get('vendor')
        vendor = get_object_or_404(Vendor, pk=vendor_id)
        require_vendor_access(request.user, vendor, VendorPermission.EXPENSES)

        from django.db.models import Sum
        from django.utils import timezone
        from .models import ExpenseRecurrence, FIXED_EXPENSE_CATEGORIES

        today = timezone.localdate()
        month_qs = Expense.objects.filter(
            vendor=vendor, recurrence=ExpenseRecurrence.NONE,
            date__year=today.year, date__month=today.month,
        )
        total = month_qs.aggregate(total=Sum('amount'))['total'] or 0
        by_category = list(
            month_qs.values('category').annotate(total=Sum('amount')).order_by('-total')
        )
        fixed_total = sum(
            (row['total'] for row in by_category if row['category'] in FIXED_EXPENSE_CATEGORIES),
            Decimal('0'),
        )
        variable_total = (total or 0) - fixed_total
        recurring_count = Expense.objects.filter(
            vendor=vendor, is_active=True
        ).exclude(recurrence=ExpenseRecurrence.NONE).count()

        # Gross revenue for the same calendar month, same committed-sale rule
        # as OrderViewSet.sales_summary()/mine() — a Wave order only counts
        # once paid; CASH and any POS sale count once placed.
        gross_revenue = OrderItem.objects.filter(
            product__vendor=vendor,
        ).filter(
            Q(order__payment_status=PaymentStatus.PAID)
            | Q(order__payment_method=PaymentMethod.CASH)
            | Q(order__channel=OrderChannel.POS)
        ).filter(
            order__created_at__year=today.year, order__created_at__month=today.month,
        ).aggregate(total=Sum('line_total'))['total'] or 0

        net_margin_amount = gross_revenue - (total or 0)
        net_margin_pct = round((net_margin_amount / gross_revenue) * 100, 1) if gross_revenue > 0 else None

        return Response({
            'month_total': total,
            'by_category': by_category,
            'fixed_total': fixed_total,
            'variable_total': variable_total,
            'recurring_count': recurring_count,
            'gross_revenue': gross_revenue,
            'net_margin_amount': net_margin_amount,
            'net_margin_pct': net_margin_pct,
        })

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def salaries(self, request):
        """?vendor=<id> -> one row per staff member with a monthly_salary set:
        their expected amount and whether this month's salary Expense already
        exists. Powers the Salaires tab's checklist + recap. Nothing here
        creates anything — pay() does that, on an explicit click."""
        from django.utils import timezone
        from vendors.models import VendorStaff
        from .models import ExpenseRecurrence

        vendor_id = request.query_params.get('vendor')
        vendor = get_object_or_404(Vendor, pk=vendor_id)
        require_vendor_access(request.user, vendor, VendorPermission.EXPENSES)

        today = timezone.localdate()
        staff = (
            VendorStaff.objects
            .filter(vendor=vendor, monthly_salary__isnull=False)
            .select_related('user')
            .order_by('user__first_name', 'user__last_name')
        )
        paid_this_month = {
            e.staff_member_id: e
            for e in Expense.objects.filter(
                vendor=vendor, category=ExpenseCategory.SALARY, recurrence=ExpenseRecurrence.NONE,
                staff_member_id__in=[s.id for s in staff],
                date__year=today.year, date__month=today.month,
            )
        }

        rows = []
        expected_total = 0
        paid_total = 0
        for s in staff:
            expected_total += s.monthly_salary
            paid = paid_this_month.get(s.id)
            if paid:
                paid_total += paid.amount
            name = f"{s.user.first_name} {s.user.last_name}".strip() or s.user.username
            rows.append({
                'staff_id': s.id,
                'name': name,
                'monthly_salary': s.monthly_salary,
                'paid_this_month': paid is not None,
                'paid_expense_id': paid.id if paid else None,
                'paid_date': paid.date if paid else None,
                'paid_amount': paid.amount if paid else None,
            })

        return Response({
            'rows': rows,
            'expected_total': expected_total,
            'paid_total': paid_total,
            'due_total': expected_total - paid_total,
        })

    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def pay_salary(self, request):
        """{vendor, staff_id} -> creates this month's salary Expense for that
        staff member at their preset monthly_salary. One click, no auto-pay:
        the vendor confirms each payment explicitly. 400s if already paid
        this month or if the staff member has no monthly_salary set."""
        from django.utils import timezone
        from vendors.models import VendorStaff
        from .models import ExpenseRecurrence

        vendor = self._vendor_from_request(request.data)
        require_feature(vendor, "expenses")
        staff_id = request.data.get('staff_id')
        staff = get_object_or_404(VendorStaff, pk=staff_id, vendor=vendor)
        if staff.monthly_salary is None:
            raise ValidationError({'staff_id': "Ce membre n'a pas de salaire mensuel défini."})

        today = timezone.localdate()
        already_paid = Expense.objects.filter(
            vendor=vendor, category=ExpenseCategory.SALARY, recurrence=ExpenseRecurrence.NONE,
            staff_member=staff, date__year=today.year, date__month=today.month,
        ).exists()
        if already_paid:
            raise ValidationError({'staff_id': "Le salaire de ce mois a déjà été enregistré."})

        name = f"{staff.user.first_name} {staff.user.last_name}".strip() or staff.user.username
        expense = Expense.objects.create(
            vendor=vendor, category=ExpenseCategory.SALARY, label=f"Salaire {name}",
            amount=staff.monthly_salary, date=today, staff_member=staff,
        )
        return Response(ExpenseSerializer(expense).data, status=201)


@api_view(['GET'])
def category_tree_view(request):
    """
    Returns the category hierarchy structure.
    - If slug is provided: Returns the parent category and its immediate children
    - If no slug: Returns all root categories
    """
    slug = request.GET.get('slug', None)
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
        'variants__attribute_values__attribute', 'variants__location', 'images', 'videos',
        # VendorPublicSerializer (boutique de chaque produit) : sans ces
        # préchargements, chaque produit coûtait 8 requêtes de plus.
        'vendor__delivery_zones', 'vendor__banners', 'vendor__testimonials',
        'vendor__featured_products',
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
        # "My own, including drafts" bypass below is scoped to vendors NOT
        # currently locked for a lapsed subscription (see
        # vendors.access.my_vendor_ids) — a PAST_DUE vendor's own staff now
        # lose dashboard visibility into their products too, not just buyers.
        own_vendor_ids = my_vendor_ids(user) if user.is_authenticated else Vendor.objects.none()
        if user.is_authenticated:
            if not user.is_staff:
                queryset = queryset.filter(Q(is_active=True) | Q(vendor_id__in=own_vendor_ids)).distinct()
        else:
            queryset = queryset.filter(is_active=True)

        # Archived products never show publicly, even if somehow left
        # is_active=True — the vendor's own staff can still reach them
        # through /products/mine/?is_archived=true to unarchive.
        if not (user.is_authenticated and user.is_staff):
            hide_archived = Q(is_archived=True)
            if user.is_authenticated:
                hide_archived &= ~Q(vendor_id__in=own_vendor_ids)
            queryset = queryset.exclude(hide_archived).distinct()

        # A lapsed subscription hides the shop from buyers AND from the
        # vendor's own dashboard now (own_vendor_ids already excludes a
        # locked vendor, so this exclusion applies to everyone but admins).
        if not (user.is_authenticated and user.is_staff):
            hide = Q(vendor__subscription_status__in=["PAST_DUE", "CANCELED"])
            if user.is_authenticated:
                hide &= ~Q(vendor_id__in=own_vendor_ids)
            queryset = queryset.exclude(hide).distinct()

        # A vendor who's switched their own shop off (Vendor.is_active=False,
        # the "Boutique active" toggle in Paramètres) disappears from buyers
        # the same way — their own staff/admins still see it, so the vendor
        # can keep managing products while deactivated.
        if not (user.is_authenticated and user.is_staff):
            hide_inactive_vendor = Q(vendor__is_active=False)
            if user.is_authenticated:
                hide_inactive_vendor &= ~Q(vendor_id__in=own_vendor_ids)
            queryset = queryset.exclude(hide_inactive_vendor).distinct()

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

                        # Always expand to descendants, at any depth — a leaf
                        # category naturally has none, so this returns just
                        # itself there; an intermediate node (e.g. "Yeux")
                        # now correctly pulls in its own leaf-level products
                        # (e.g. "Mascara") too, instead of matching nothing.
                        descendant_ids = filter_category.get_all_descendant_ids(include_self=True)

                        all_filter_category_ids.update(descendant_ids)
                        
                    except Category.DoesNotExist:
                        continue
                
                if all_filter_category_ids:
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
        # 4c. CURATED SECTION FILTERS — the three flags a vendor/admin can set
        # per product (Product.is_new/is_best_seller/is_gamme), used by the
        # homepage's "Featured / Nouveautés / Meilleures ventes" tabs.
        # ============================================
        for flag in ('is_new', 'is_best_seller', 'is_gamme'):
            flag_param = self.request.query_params.get(flag)
            if flag_param in ('1', 'true', 'True'):
                queryset = queryset.filter(**{flag: True})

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
        require_vendor_access(
            self.request.user, vendor, VendorPermission.PRODUCTS,
            message="Vous n'êtes pas autorisé à modifier ce produit.",
        )

    def perform_create(self, serializer):
        vendor_id = self.request.data.get("vendor")
        vendor = get_object_or_404(Vendor, pk=vendor_id) if vendor_id else None
        if vendor:
            self._check_vendor_ownership(vendor)
            check_limit(vendor, "products", used_count(vendor, "products"))
        elif not self.request.user.is_staff:
            raise PermissionDenied("Un produit doit être rattaché à une boutique.")
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        if serializer.instance.vendor:
            self._check_vendor_ownership(serializer.instance.vendor)
            # Sortir un produit des archives le fait recompter dans l'offre.
            if serializer.instance.is_archived and serializer.validated_data.get("is_archived") is False:
                vendor = serializer.instance.vendor
                check_limit(vendor, "products", used_count(vendor, "products"))
        elif not self.request.user.is_staff:
            raise PermissionDenied("Vous n'êtes pas autorisé à modifier ce produit.")
        serializer.save()

    def perform_destroy(self, instance):
        if instance.vendor:
            self._check_vendor_ownership(instance.vendor)
        elif not self.request.user.is_staff:
            raise PermissionDenied("Vous n'êtes pas autorisé à supprimer ce produit.")
        try:
            instance.delete()
        except ProtectedError:
            raise ValidationError(
                "Ce produit a déjà été commandé — son historique de ventes doit être conservé. "
                "Archivez-le plutôt pour le retirer de la boutique."
            )

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def mine(self, request):
        """All of the requesting user's own products — active AND draft — across every
        vendor shop they staff. Powers the vendor dashboard's product list."""
        products = Product.objects.filter(vendor_id__in=my_vendor_ids(request.user)).distinct().select_related(
            'category', 'fournisseur', 'vendor', 'unit'
        ).prefetch_related('variants', 'images').order_by('-created_at')

        is_active_param = request.query_params.get('is_active')
        if is_active_param in ('true', 'True', '1'):
            products = products.filter(is_active=True)
        elif is_active_param in ('false', 'False', '0'):
            products = products.filter(is_active=False)

        # Archived products are hidden from the normal list by default — the
        # vendor opts in with ?is_archived=true to see (and unarchive) them.
        is_archived_param = request.query_params.get('is_archived')
        if is_archived_param in ('true', 'True', '1'):
            products = products.filter(is_archived=True)
        else:
            products = products.filter(is_archived=False)

        category_param = request.query_params.get('category')
        if category_param:
            products = products.filter(category__slug=category_param)

        start_date = request.query_params.get('start_date')
        if start_date:
            products = products.filter(created_at__date__gte=start_date)
        end_date = request.query_params.get('end_date')
        if end_date:
            products = products.filter(created_at__date__lte=end_date)

        # Stock is tracked per-variant (every product, SIMPLE or VARIABLE, has
        # at least one real ProductVariant row) — annotate the per-product
        # total so "low"/"out" filtering and the -stock_total sort both match
        # what the Produits table's StockBadge actually displays.
        products = products.annotate(stock_total=Sum('variants__stock'))
        stock_status_param = request.query_params.get('stock_status')
        if stock_status_param == 'out':
            products = products.filter(stock_total=0)
        elif stock_status_param == 'low':
            products = products.filter(stock_total__gt=0, stock_total__lt=self.LOW_STOCK_THRESHOLD)
        elif stock_status_param == 'in_stock':
            products = products.filter(stock_total__gte=self.LOW_STOCK_THRESHOLD)

        # search_fields (class-level, shared with the public catalog's list())
        # only covers name/description — a vendor searching their own catalog
        # also expects a SKU match, so that's handled here explicitly instead
        # of widening the shared SearchFilter (which would also affect public
        # search and needs its own dedupe story for a to-many join).
        search_param = request.query_params.get('search')
        if search_param:
            products = products.filter(
                Q(name__icontains=search_param)
                | Q(description__icontains=search_param)
                | Q(sku__icontains=search_param)
                | Q(variants__sku__icontains=search_param)
                # Exact (not icontains) — a scanned barcode is a precise
                # value, not a fuzzy fragment, and an EAN-13 substring match
                # would risk matching unrelated codes.
                | Q(variants__barcode__iexact=search_param)
            ).distinct()

        ordering_param = request.query_params.get('ordering')
        if ordering_param in ('stock_total', '-stock_total'):
            products = products.order_by(ordering_param)
        elif ordering_param and ordering_param.lstrip('-') in self.ordering_fields:
            products = products.order_by(ordering_param)

        page = self.paginate_queryset(products)
        serializer = self.get_serializer(page if page is not None else products, many=True)
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def lookup_barcode(self, request):
        """Exact match for a scanned barcode (POS / product list) — unlike
        mine()'s fuzzy ?search=, this returns a single unambiguous product
        or 404, since a barcode scan should jump straight to one item."""
        code = normalize_barcode(request.query_params.get('barcode'))
        if not code:
            raise ValidationError({"barcode": "Ce champ est requis."})
        product = Product.objects.filter(
            vendor_id__in=my_vendor_ids(request.user), variants__barcode__iexact=code
        ).select_related('category', 'fournisseur', 'vendor', 'unit').prefetch_related('variants', 'images').first()
        if not product:
            return Response({"detail": "Aucun produit ne correspond à ce code-barres."}, status=404)
        serializer = self.get_serializer(product)
        return Response(serializer.data)

    @action(detail=False, methods=["get"], permission_classes=[AllowAny])
    def suggest(self, request):
        """Search-as-you-type dropdown: a handful of matching products and
        categories for the storefront search bar. Deliberately separate from
        the full /products/ list (which uses the heavy ProductSerializer and
        matches on name+description) — this fires on every keystroke, so it
        stays cheap and narrowly matches on name only."""
        q = (request.query_params.get('q') or '').strip()
        if len(q) < 2:
            return Response({'products': [], 'categories': [], 'vendors': []})

        products = Product.objects.filter(is_active=True, name__icontains=q).select_related(
            'category'
        ).prefetch_related('variants', 'images').order_by('name')[:6]
        categories = Category.objects.filter(is_active=True, name__icontains=q).order_by('name')[:4]
        vendors = Vendor.objects.filter(status='APPROVED', is_active=True, name__icontains=q).order_by('name')[:3]

        return Response({
            'products': ProductSuggestionSerializer(products, many=True, context={'request': request}).data,
            'categories': CategorySerializer(categories, many=True, context={'request': request}).data,
            'vendors': [
                {
                    'name': v.name,
                    'slug': v.slug,
                    'logo': request.build_absolute_uri(v.logo.url) if v.logo else None,
                }
                for v in vendors
            ],
        })

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def categories_mine(self, request):
        """Distinct categories among the requesting user's own products —
        powers the POS category filter tabs. One indexed DISTINCT query
        (join + dedupe), not a per-category existence check, so only
        categories that actually have at least one of this vendor's products
        show up — never an empty tab. Same shared-read scoping as mine()
        (any vendor the user staffs, not gated to a specific permission)."""
        is_active_param = request.query_params.get('is_active')
        category_filter = {'products__vendor_id__in': my_vendor_ids(request.user)}
        if is_active_param in ('true', 'True', '1'):
            category_filter['products__is_active'] = True
        elif is_active_param in ('false', 'False', '0'):
            category_filter['products__is_active'] = False
        categories = Category.objects.filter(**category_filter).distinct().order_by('name')
        return Response(CategorySerializer(categories, many=True).data)

    @action(detail=False, methods=["post"], permission_classes=[IsAuthenticated])
    def bulk(self, request):
        """Bulk activate/deactivate/delete, scoped to the requester's own products.
        Ownership is enforced by construction — any id that isn't one of the
        requester's own products is silently dropped from the batch, not 403'd."""
        action_name = request.data.get('action')
        product_ids = request.data.get('product_ids') or []
        if action_name not in ('activate', 'deactivate', 'archive', 'unarchive', 'delete'):
            raise ValidationError("action doit être 'activate', 'deactivate', 'archive', 'unarchive' ou 'delete'.")
        if not isinstance(product_ids, list) or not product_ids:
            raise ValidationError("product_ids doit être une liste non vide.")

        qs = Product.objects.filter(
            id__in=product_ids, vendor_id__in=permitted_vendor_ids(request.user, VendorPermission.PRODUCTS)
        ).distinct()

        if action_name == 'delete':
            # One at a time, each in its own savepoint: a product with order
            # history is PROTECTED (see OrderItem.product) and must not sink
            # the rest of the batch — it's skipped, not fatal.
            affected = 0
            skipped = []
            for product in qs:
                try:
                    with transaction.atomic():
                        product.delete()
                    affected += 1
                except ProtectedError:
                    skipped.append(product.name)
            return Response({'action': action_name, 'affected': affected, 'skipped': skipped})

        if action_name == 'unarchive':
            archived = qs.filter(is_archived=True)
            for vendor in Vendor.objects.filter(id__in=archived.values("vendor_id")):
                check_limit(
                    vendor, "products", used_count(vendor, "products"),
                    adding=archived.filter(vendor=vendor).count(),
                )

        if action_name in ('archive', 'unarchive'):
            affected = qs.update(is_archived=(action_name == 'archive'), updated_at=timezone.now())
            return Response({'action': action_name, 'affected': affected})

        # QuerySet.update() bypasses Model.save(), so the auto_now
        # updated_at field (only touched by save()) needs setting explicitly.
        affected = qs.update(is_active=(action_name == 'activate'), updated_at=timezone.now())
        return Response({'action': action_name, 'affected': affected})

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated], url_path='duplicate')
    def duplicate(self, request, slug=None):
        """Clone a product (core fields + variants) as a new draft — a quick
        way to create a near-identical listing (e.g. a new scent/size line)
        without retyping everything. The clone starts inactive so the vendor
        reviews/adjusts it (name, price, stock) before it goes live; gallery
        images and videos are NOT copied (they're file-backed, not just rows,
        and a fresh listing shouldn't silently inherit another product's
        photos beyond the shared cover image field, which is just a path)."""
        original = self.get_object()
        vendor_ids = permitted_vendor_ids(request.user, VendorPermission.PRODUCTS)
        if original.vendor_id not in vendor_ids:
            raise PermissionDenied("Vous n'avez pas accès à ce produit.")
        check_limit(original.vendor, "products", used_count(original.vendor, "products"))

        with transaction.atomic():
            clone = Product.objects.create(
                name=f"{original.name} (copie)",
                description=original.description,
                ingredients=original.ingredients,
                image=original.image,
                sku='',
                product_type=original.product_type,
                fournisseur=original.fournisseur,
                vendor=original.vendor,
                unit=original.unit,
                category=original.category,
                is_active=False,
                is_archived=False,
            )
            for variant in original.variants.all():
                new_variant = ProductVariant.objects.create(
                    product=clone,
                    # None, not '' — ProductVariant.sku is unique=True, and an
                    # empty string is still a real value for that constraint
                    # (unlike NULL), so duplicating more than one variant (or
                    # duplicating twice) would collide on a shared ''.
                    sku=None,
                    price=variant.price,
                    promo_price=variant.promo_price,
                    stock=0,
                    size=variant.size,
                    color=variant.color,
                    image=variant.image,
                    is_active=variant.is_active,
                    location=variant.location,
                )
                new_variant.attribute_values.set(variant.attribute_values.all())

        serializer = self.get_serializer(clone)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["post"], permission_classes=[IsAuthenticated])
    def import_preview(self, request):
        """Step 1 of the Odoo-style product import: parse the uploaded file
        and return its headers, a guessed field mapping, and the first few
        rows so the vendor can review/adjust the mapping before committing
        to anything. Same two-phase shape as ClientViewSet.import_preview
        (invoicing/views.py)."""
        vendor_id = request.data.get("vendor")
        vendor = get_object_or_404(Vendor, pk=vendor_id) if vendor_id else None
        if not vendor:
            raise ValidationError({"vendor": "Ce champ est requis."})
        self._check_vendor_ownership(vendor)

        uploaded_file = request.FILES.get("file")
        if not uploaded_file:
            raise ValidationError({"file": "Ce champ est requis."})
        try:
            headers, rows = import_products.parse_uploaded_file(uploaded_file)
        except import_products.ImportParseError as e:
            raise ValidationError({"file": str(e)})

        return Response({
            "vendor": str(vendor.id),
            "headers": headers,
            "mapping": import_products.guess_mapping(headers),
            "field_choices": [{"key": k, "label": l} for k, l in import_products.FIELD_CHOICES],
            "preview_rows": rows[:10],
            "total_rows": len(rows),
        })

    @action(detail=False, methods=["post"], permission_classes=[IsAuthenticated])
    def import_file(self, request):
        """Step 2: re-parses the same re-uploaded file (stateless between
        steps, same reasoning as the client import) with the vendor's
        confirmed/adjusted mapping and actually creates the Product/
        ProductVariant rows. Partial success: invalid rows are skipped and
        itemized in the response rather than aborting the whole file."""
        vendor_id = request.data.get("vendor")
        vendor = get_object_or_404(Vendor, pk=vendor_id) if vendor_id else None
        if not vendor:
            raise ValidationError({"vendor": "Ce champ est requis."})
        self._check_vendor_ownership(vendor)

        uploaded_file = request.FILES.get("file")
        if not uploaded_file:
            raise ValidationError({"file": "Ce champ est requis."})
        mapping_raw = request.data.get("mapping")
        if not mapping_raw:
            raise ValidationError({"mapping": "Ce champ est requis."})
        try:
            mapping = json.loads(mapping_raw) if isinstance(mapping_raw, str) else mapping_raw
        except (TypeError, ValueError):
            raise ValidationError({"mapping": "Format invalide."})
        mapped_fields = set(mapping.values())
        missing_required = import_products.REQUIRED_FIELDS - mapped_fields
        if missing_required:
            required_labels = dict(import_products.FIELD_CHOICES)
            labels = ", ".join(f"« {required_labels[f]} »" for f in missing_required)
            raise ValidationError({"mapping": f"Associez au moins une colonne aux champs requis : {labels}."})

        try:
            headers, rows = import_products.parse_uploaded_file(uploaded_file)
        except import_products.ImportParseError as e:
            raise ValidationError({"file": str(e)})

        summary = import_products.import_rows(vendor, headers, rows, mapping)
        return Response(summary)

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
        vendor_ids = set(permitted_vendor_ids(request.user, VendorPermission.PRODUCTS))

        qs = ProductVariant.objects.filter(
            product__vendor_id__in=vendor_ids
        ).select_related('product', 'location').prefetch_related('attribute_values__attribute')

        search = request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(product__name__icontains=search) | Q(sku__icontains=search) | Q(location__name__icontains=search)
            )

        stock_status_param = request.query_params.get('stock_status', 'all')
        if stock_status_param == 'out':
            qs = qs.filter(stock=0)
        elif stock_status_param == 'low':
            qs = qs.filter(stock__gt=0, stock__lt=self.LOW_STOCK_THRESHOLD)

        start_date = request.query_params.get('start_date')
        if start_date:
            qs = qs.filter(product__created_at__date__gte=start_date)
        end_date = request.query_params.get('end_date')
        if end_date:
            qs = qs.filter(product__created_at__date__lte=end_date)

        category_param = request.query_params.get('category')
        if category_param:
            qs = qs.filter(product__category__slug=category_param)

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
            ).exclude(status=OrderStatus.CANCELLED).filter(
                Q(order__payment_status=PaymentStatus.PAID)
                | Q(order__payment_method=PaymentMethod.CASH)
                | Q(order__channel=OrderChannel.POS)
            ).values('variant_id').annotate(units=Sum('quantity'))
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
                'location': v.location.name if v.location else '',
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
            # Dans l'ordre choisi par le vendeur : la première valeur reçoit la
            # version unique du produit (voir plus bas).
            order = [str(value_id) for value_id in group]
            values.sort(key=lambda v: order.index(str(v.id)) if str(v.id) in order else len(order))
            value_groups.append(values)

        combinations = list(cartesian_product(*value_groups))
        if len(combinations) > self.MAX_GENERATED_VARIANTS:
            return Response(
                {"error": f"Trop de combinaisons ({len(combinations)}). Maximum {self.MAX_GENERATED_VARIANTS}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        variants = list(
            ProductVariant.objects.filter(product=product).prefetch_related("attribute_values").order_by("created_at")
        )
        existing_combos = set()
        # Versions sans option, actives : la version unique d'un produit simple.
        bare = []
        for variant in variants:
            combo = frozenset(v.id for v in variant.attribute_values.all())
            if combo:
                existing_combos.add(combo)
            elif variant.is_active:
                bare.append(variant)

        # Prix de départ des nouvelles variantes : celui du produit (sa version
        # unique, sinon sa première variante). Jamais 0 F, que le site de la
        # boutique afficherait aussitôt comme prix du produit.
        reference = bare[0] if bare else (variants[0] if variants else None)
        start_price = reference.price if reference else 0
        start_promo = reference.promo_price if reference else None

        created = []
        with transaction.atomic():
            for combo in combinations:
                combo_ids = frozenset(v.id for v in combo)
                if combo_ids in existing_combos:
                    continue
                # La version unique devient la première variante, avec son
                # stock, son code-barres et son historique : laissée à part,
                # les clients la verraient sous le nom « Options ».
                variant = bare.pop(0) if bare else ProductVariant.objects.create(
                    product=product, price=start_price, promo_price=start_promo, stock=0,
                )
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
            return queryset.filter(Q(is_active=True) | Q(product__vendor_id__in=my_vendor_ids(user))).distinct()
        return queryset.filter(is_active=True)

    def _check_vendor_ownership(self, vendor):
        require_vendor_access(
            self.request.user, vendor, VendorPermission.PRODUCTS,
            message="Vous n'êtes pas autorisé à modifier cette variante.",
        )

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
        try:
            instance.delete()
        except ProtectedError:
            raise ValidationError(
                "Cette variante a déjà été commandée — son historique de ventes doit être conservé. "
                "Désactivez-la plutôt pour la retirer de la vente."
            )

    @action(detail=True, methods=["post"])
    def receive_stock(self, request, pk=None):
        """Scanning an existing product's barcode again (restocking) must add
        to its count, never create a duplicate product — this is the atomic
        +N used for that: an F() update, not read-then-write, so two rapid
        scans of the same barcode can't race and drop a unit."""
        variant = self.get_object()
        self._check_vendor_ownership(variant.product.vendor)
        quantity = request.data.get("quantity", 1)
        try:
            quantity = int(quantity)
        except (TypeError, ValueError):
            raise ValidationError({"quantity": "Doit être un nombre entier."})
        if quantity < 1:
            raise ValidationError({"quantity": "Doit être au moins 1."})
        ProductVariant.objects.filter(pk=variant.pk).update(stock=F("stock") + quantity)
        variant.refresh_from_db()
        return Response(ProductVariantSerializer(variant, context={"request": request}).data)

class ProductImageViewSet(viewsets.ModelViewSet):
    serializer_class = ProductImageSerializer
    permission_classes = [IsProductVendorStaffOrReadOnly]

    def get_queryset(self):
        return ProductImage.objects.select_related('product', 'product__vendor')

    def _check_vendor_ownership(self, vendor):
        require_vendor_access(
            self.request.user, vendor, VendorPermission.PRODUCTS,
            message="Vous n'êtes pas autorisé à modifier ces images.",
        )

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
        require_vendor_access(
            self.request.user, vendor, VendorPermission.PRODUCTS,
            message="Vous n'êtes pas autorisé à modifier ces vidéos.",
        )

    def perform_create(self, serializer):
        product_id = self.request.data.get("product_pkId")
        product = get_object_or_404(Product, pk=product_id) if product_id else None
        if not product:
            raise PermissionDenied("product_pkId est requis.")
        self._check_vendor_ownership(product.vendor)
        if product.videos.count() >= self.MAX_VIDEOS_PER_PRODUCT:
            raise ValidationError(f"Maximum {self.MAX_VIDEOS_PER_PRODUCT} vidéos par produit.")
        from catalog.services.tiktok import video_id

        number = video_id(serializer.validated_data["tiktok_url"])
        if number and product.videos.filter(tiktok_url__contains=f"/video/{number}").exists():
            raise ValidationError({"tiktok_url": "Cette vidéo est déjà ajoutée à ce produit."})
        # Toujours en dernier : la position envoyée par le navigateur
        # (nombre de vidéos) créait des doublons après une suppression, et
        # deux vidéos à la même position ne pouvaient plus être échangées.
        last = product.videos.aggregate(last=Max("position"))["last"]
        serializer.save(product=product, position=0 if last is None else last + 1)

    def perform_update(self, serializer):
        self._check_vendor_ownership(serializer.instance.product.vendor)
        serializer.save()

    def perform_destroy(self, instance):
        self._check_vendor_ownership(instance.product.vendor)
        instance.delete()


class MarketingImageViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Upload-only gallery for images attached to a one-off WhatsApp
    marketing send (see OrderViewSet.send_marketing_message) — separate from
    ProductImage since these aren't part of a product's permanent gallery."""
    serializer_class = MarketingImageSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return MarketingImage.objects.filter(
            vendor_id__in=permitted_vendor_ids(self.request.user, VendorPermission.ORDERS)
        )

    def _vendor(self):
        vendor_id = self.request.data.get("vendor") or self.request.query_params.get("vendor")
        vendor = get_object_or_404(Vendor, pk=vendor_id) if vendor_id else None
        if not vendor:
            raise ValidationError({"vendor": "Ce champ est requis."})
        require_vendor_access(
            self.request.user, vendor, VendorPermission.ORDERS,
            message="Vous n'êtes pas autorisé à envoyer des messages marketing pour cette boutique.",
        )
        return vendor

    def perform_create(self, serializer):
        serializer.save(vendor=self._vendor())

    def perform_destroy(self, instance):
        require_vendor_access(
            self.request.user, instance.vendor, VendorPermission.ORDERS,
            message="Vous n'êtes pas autorisé à supprimer cette image.",
        )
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


class GammeViewSet(viewsets.ModelViewSet):
    """A vendor's own gammes (bundles). Owner-scoped writes; `mine` lists the
    requesting vendor's gammes; `public` lists every visible gamme across all
    shops for the storefront."""
    lookup_field = 'slug'
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = GammeDeProduit.objects.prefetch_related('products__variants')
        if self.action in ('public', 'retrieve') and (not user.is_authenticated):
            return qs
        if user.is_authenticated and user.is_staff:
            return qs
        return qs.filter(vendor_id__in=my_vendor_ids(user)).distinct()

    def get_serializer_class(self):
        if self.action == 'public':
            return GammePublicSerializer
        return GammeSelfSerializer

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx['gamme_vendor'] = self._resolve_vendor(silent=True)
        return ctx

    def _resolve_vendor(self, silent=False):
        v = Vendor.objects.filter(id__in=my_vendor_ids(self.request.user)).distinct().first()
        if not v and not silent:
            raise ValidationError("Aucune boutique.")
        return v

    def perform_create(self, serializer):
        vendor = self._resolve_vendor()
        require_vendor_access(self.request.user, vendor, VendorPermission.PRODUCTS,
                              message="Vous n'êtes pas autorisé à gérer les gammes.")
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        require_vendor_access(self.request.user, serializer.instance.vendor, VendorPermission.PRODUCTS,
                              message="Vous n'êtes pas autorisé à gérer cette gamme.")
        serializer.save()

    def perform_destroy(self, instance):
        require_vendor_access(self.request.user, instance.vendor, VendorPermission.PRODUCTS,
                              message="Vous n'êtes pas autorisé à supprimer cette gamme.")
        instance.delete()

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def mine(self, request):
        vendor = self._resolve_vendor()
        gammes = GammeDeProduit.objects.filter(vendor=vendor).prefetch_related('products__variants')
        return Response(GammeSelfSerializer(gammes, many=True, context=self.get_serializer_context()).data)

    @action(detail=False, methods=['get'], permission_classes=[AllowAny])
    def public(self, request):
        qs = (GammeDeProduit.objects
              .filter(is_active=True, show_on_boutique=True, vendor__status='APPROVED', vendor__is_active=True)
              .exclude(vendor__subscription_status__in=['PAST_DUE', 'CANCELED'])
              .select_related('vendor').prefetch_related('products__variants')
              .order_by('-created_at'))
        return Response(GammePublicSerializer(qs, many=True, context={'request': request}).data)

    @action(detail=True, methods=['get'], permission_classes=[AllowAny], url_path='public')
    def public_detail(self, request, slug=None):
        gamme = get_object_or_404(
            GammeDeProduit.objects.select_related('vendor').prefetch_related('products__variants'),
            slug=slug, is_active=True, show_on_boutique=True,
        )
        return Response(GammePublicSerializer(gamme, context={'request': request}).data)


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
        
        
        if self.request.user.is_authenticated:
            cart, created = Cart.objects.get_or_create(user=self.request.user)
        else:
            session_key = self.request.session.session_key
            if not session_key or not self.request.session.exists(session_key):
                self.request.session.create()
                session_key = self.request.session.session_key
            
            cart, created = Cart.objects.get_or_create(session_key=session_key)
            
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
    pagination_class = StandardResultsSetPagination
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['order_number', 'customer_name', 'customer_phone']
    ordering_fields = ['created_at']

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
                    id__in=my_vendor_ids(user), products__order_items__order=order
                ).values_list('id', flat=True)
            )
            if not vendor_ids:
                raise PermissionDenied("Vous n'avez pas accès à cette commande.")
            # Unpaid online orders aren't visible to the vendor yet (mirrors the
            # `mine` list filter).
            visible = (
                order.payment_status == PaymentStatus.PAID
                or order.payment_method == PaymentMethod.CASH
                or order.channel == OrderChannel.POS
            )
            if not visible:
                raise PermissionDenied("Cette commande n'est pas encore payée.")
            serializer = VendorOrderSerializer(
                order, context={'request': request, 'vendor_ids': vendor_ids}
            )
        return Response(serializer.data)

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def mine(self, request):
        """Orders containing at least one of the requesting user's vendor(s)'
        products, with items pre-filtered to just those vendors' own lines."""
        vendor_ids = set(my_vendor_ids(request.user))
        # status filters on the same joined item as the vendor scope (a single
        # .filter() call), so a match can't come from a different item than the
        # one that satisfies vendor scoping in a multi-vendor order.
        item_filter = {'items__product__vendor_id__in': vendor_ids}
        status_param = request.query_params.get('status')
        if status_param:
            item_filter['items__status'] = status_param
        category_param = request.query_params.get('category')
        if category_param:
            item_filter['items__product__category__slug'] = category_param
        orders = Order.objects.filter(**item_filter).distinct() \
            .select_related('user').prefetch_related('items__product__vendor', 'items__variant') \
            .order_by('-created_at')
        # A vendor only sees an online order once the buyer has actually paid.
        # Cash-on-delivery orders show immediately (the buyer committed to pay
        # the courier). POS sales are always the vendor's own.
        orders = orders.filter(
            Q(payment_status=PaymentStatus.PAID)
            | Q(payment_method=PaymentMethod.CASH)
            | Q(channel=OrderChannel.POS)
        )
        # channel is a plain Order-level field (not per-item), so it doesn't
        # need the same single-.filter()-call scoping the status param above
        # requires to avoid matching a different item than the vendor scope.
        channel_param = request.query_params.get('channel')
        if channel_param:
            orders = orders.filter(channel=channel_param)
        payment_method_param = request.query_params.get('payment_method')
        if payment_method_param:
            orders = orders.filter(payment_method=payment_method_param)
        # Tolerant date-range filter — an invalid/missing value is just
        # ignored rather than erroring, matching status/channel above.
        start_param = request.query_params.get('start_date')
        if start_param:
            try:
                orders = orders.filter(created_at__date__gte=date.fromisoformat(start_param))
            except ValueError:
                pass
        end_param = request.query_params.get('end_date')
        if end_param:
            try:
                orders = orders.filter(created_at__date__lte=date.fromisoformat(end_param))
            except ValueError:
                pass
        orders = self.filter_queryset(orders)
        page = self.paginate_queryset(orders)
        serializer = VendorOrderSerializer(
            page if page is not None else orders, many=True,
            context={'request': request, 'vendor_ids': vendor_ids},
        )
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def sales_summary(self, request):
        """Revenue/count summary for the Ventes page, split by channel —
        mirrors mine()'s exact filter set (search/status/channel/date range)
        so the summary never disagrees with what the table below it shows.
        Unlike stats() (the dashboard KPI endpoint), nothing is excluded by
        default: Ventes is a full history, not a "current health" snapshot."""
        vendor_ids = set(my_vendor_ids(request.user))
        items = OrderItem.objects.filter(product__vendor_id__in=vendor_ids)
        # A line only counts as a sale once the money is actually committed —
        # same rule as mine(): paid Wave, any CASH order, or a POS sale. An
        # abandoned/failed Wave checkout is not a vente, however "full
        # history" this view otherwise is.
        items = items.filter(
            Q(order__payment_status=PaymentStatus.PAID)
            | Q(order__payment_method=PaymentMethod.CASH)
            | Q(order__channel=OrderChannel.POS)
        )

        status_param = request.query_params.get('status')
        if status_param:
            items = items.filter(status=status_param)
        channel_param = request.query_params.get('channel')
        if channel_param:
            items = items.filter(order__channel=channel_param)
        payment_method_param = request.query_params.get('payment_method')
        if payment_method_param:
            items = items.filter(order__payment_method=payment_method_param)
        category_param = request.query_params.get('category')
        if category_param:
            items = items.filter(product__category__slug=category_param)
        search_param = request.query_params.get('search')
        if search_param:
            items = items.filter(
                Q(order__order_number__icontains=search_param) |
                Q(order__customer_name__icontains=search_param) |
                Q(order__customer_phone__icontains=search_param)
            )
        start_date_val = None
        end_date_val = None
        start_param = request.query_params.get('start_date')
        if start_param:
            try:
                start_date_val = date.fromisoformat(start_param)
                items = items.filter(order__created_at__date__gte=start_date_val)
            except ValueError:
                pass
        end_param = request.query_params.get('end_date')
        if end_param:
            try:
                end_date_val = date.fromisoformat(end_param)
                items = items.filter(order__created_at__date__lte=end_date_val)
            except ValueError:
                pass

        def channel_metrics(qs):
            return {
                'revenue': qs.aggregate(total=Sum('line_total'))['total'] or 0,
                'count': qs.values('order_id').distinct().count(),
            }

        # A "vs previous period" delta only means something when the vendor
        # has actually picked a date range — otherwise there's no well-defined
        # "previous period" to compare against, so previous/deltas stay null
        # and the frontend hides the trend badges rather than showing a
        # fabricated or misleading number.
        previous = None
        if start_date_val and end_date_val:
            span = (end_date_val - start_date_val) + timedelta(days=1)
            prev_end = start_date_val - timedelta(days=1)
            prev_start = prev_end - span + timedelta(days=1)
            # Re-apply every non-date filter to the same base queryset so the
            # comparison is apples-to-apples with the current period.
            prev_items = OrderItem.objects.filter(product__vendor_id__in=vendor_ids)
            prev_items = prev_items.filter(
                Q(order__payment_status=PaymentStatus.PAID)
                | Q(order__payment_method=PaymentMethod.CASH)
                | Q(order__channel=OrderChannel.POS)
            )
            if status_param:
                prev_items = prev_items.filter(status=status_param)
            if channel_param:
                prev_items = prev_items.filter(order__channel=channel_param)
            if payment_method_param:
                prev_items = prev_items.filter(order__payment_method=payment_method_param)
            if category_param:
                prev_items = prev_items.filter(product__category__slug=category_param)
            if search_param:
                prev_items = prev_items.filter(
                    Q(order__order_number__icontains=search_param) |
                    Q(order__customer_name__icontains=search_param) |
                    Q(order__customer_phone__icontains=search_param)
                )
            prev_items = prev_items.filter(
                order__created_at__date__gte=prev_start,
                order__created_at__date__lte=prev_end,
            )
            previous = {
                'total': channel_metrics(prev_items),
                'online': channel_metrics(prev_items.filter(order__channel=OrderChannel.ONLINE)),
                'pos': channel_metrics(prev_items.filter(order__channel=OrderChannel.POS)),
            }

        return Response({
            'total': channel_metrics(items),
            'online': channel_metrics(items.filter(order__channel=OrderChannel.ONLINE)),
            'pos': channel_metrics(items.filter(order__channel=OrderChannel.POS)),
            'previous': previous,
        })

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def clients(self, request):
        """One row per customer (by phone — the only reliable identifier
        under guest checkout, same caveat as _period_metrics' total_customers:
        the same person on two numbers counts twice), scoped to this
        vendor's own committed sales only. Sorted by total spent, most
        active first — vendors use this to pick who to reward/follow up
        with, not as a general CRM."""
        vendor_ids = set(my_vendor_ids(request.user))
        items = OrderItem.objects.filter(product__vendor_id__in=vendor_ids)
        items = items.filter(
            Q(order__payment_status=PaymentStatus.PAID)
            | Q(order__payment_method=PaymentMethod.CASH)
            | Q(order__channel=OrderChannel.POS)
        )
        items = items.exclude(order__customer_phone='')

        rows = (
            items.values('order__customer_phone')
            .annotate(
                total_spent=Sum('line_total'),
                order_count=Count('order_id', distinct=True),
                last_order_at=Max('order__created_at'),
            )
            .order_by('-total_spent')
        )
        # customer_name isn't stable per phone (a guest can type a different
        # name each checkout) — take whichever name appeared on their most
        # recent order rather than an arbitrary/oldest one. Built in Python
        # rather than .distinct('customer_phone') (Postgres-only DISTINCT ON)
        # so this also works against the sqlite test database.
        latest_name_by_phone = {}
        phones = [r['order__customer_phone'] for r in rows]
        for phone, name in (
            Order.objects.filter(customer_phone__in=phones)
            .order_by('-created_at')
            .values_list('customer_phone', 'customer_name')
        ):
            latest_name_by_phone.setdefault(phone, name)

        results = [
            {
                'customer_phone': r['order__customer_phone'],
                'customer_name': latest_name_by_phone.get(r['order__customer_phone'], ''),
                'total_spent': r['total_spent'] or 0,
                'order_count': r['order_count'],
                'last_order_at': r['last_order_at'],
            }
            for r in rows
        ]
        page = self.paginate_queryset(results)
        if page is not None:
            return self.get_paginated_response(page)
        return Response(results)

    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def send_marketing_message(self, request):
        """Sends a WhatsApp marketing message (text + a product link +
        optional images) to a vendor's chosen clients — the only write path
        clients() has no equivalent for, since that endpoint is read-only."""
        vendor_ids = set(permitted_vendor_ids(request.user, VendorPermission.ORDERS))

        phones = request.data.get('customer_phones') or []
        if not isinstance(phones, list) or not phones:
            raise ValidationError({"customer_phones": "Sélectionnez au moins un client."})

        message = (request.data.get('message') or '').strip()
        if not message:
            raise ValidationError({"message": "Le message ne peut pas être vide."})

        product = None
        product_id = request.data.get('product')
        if product_id:
            product = get_object_or_404(Product, pk=product_id)
            if product.vendor_id not in vendor_ids:
                raise PermissionDenied("Ce produit n'appartient pas à l'une de vos boutiques.")

        # Every targeted phone must actually be one of this vendor's own
        # customers (from a committed order) — the same Q used by clients()
        # — so this can't be used to spam arbitrary numbers.
        valid_phones = set(
            OrderItem.objects.filter(product__vendor_id__in=vendor_ids)
            .filter(
                Q(order__payment_status=PaymentStatus.PAID)
                | Q(order__payment_method=PaymentMethod.CASH)
                | Q(order__channel=OrderChannel.POS)
            )
            .values_list('order__customer_phone', flat=True)
        )
        targets = [p for p in phones if p in valid_phones]
        if not targets:
            raise ValidationError({"customer_phones": "Aucun des numéros fournis ne correspond à vos clients."})

        image_urls = []
        image_ids = request.data.get('image_ids') or []
        if image_ids:
            owned_images = MarketingImage.objects.filter(id__in=image_ids, vendor_id__in=vendor_ids)
            image_urls += [request.build_absolute_uri(img.image.url) for img in owned_images]
        if product and product.image:
            image_urls.append(request.build_absolute_uri(product.image.url))

        text = message
        if product:
            product_url = f"{settings.FRONTEND_URL.rstrip('/')}/produits/{product.slug}"
            text = f"{message}\n\n🛍️ {product.name}\n{product_url}"

        sent, failed = [], []
        for phone in targets:
            ok = whatsapp_service.send_text(phone, text)
            for url in image_urls:
                whatsapp_service.send_image(phone, url)
            (sent if ok else failed).append(phone)

        return Response({"sent": sent, "failed": failed})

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
        vendor_ids = set(my_vendor_ids(request.user))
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
        ).exclude(status=OrderStatus.CANCELLED).filter(
            # Same rule as mine()/sales_summary(): a Wave order only counts
            # once it's actually paid. Without this, an abandoned or failed
            # Wave checkout still inflates chiffre d'affaires even though no
            # money ever moved and no stock was ever touched for it.
            Q(order__payment_status=PaymentStatus.PAID)
            | Q(order__payment_method=PaymentMethod.CASH)
            | Q(order__channel=OrderChannel.POS)
        )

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
        
        # 3b. Zone de livraison : si la boutique a choisi ses zones, la
        # commande doit en viser une (la page de commande n'affiche qu'elles,
        # mais le serveur le vérifie aussi).
        try:
            cart_vendor_ids = set(
                Product.objects.filter(id__in=[i.get('product_id') for i in items_data if i.get('product_id')])
                .values_list('vendor_id', flat=True)
            )
        except (ValueError, TypeError, DjangoValidationError):
            cart_vendor_ids = set()
        zone_ok, zones = zone_is_served(cart_vendor_ids, request.data.get('shipping_quartier', ''))
        if not zone_ok:
            if zones:
                names = ", ".join(z['name'] for z in zones[:15])
                msg = (f"La boutique ne livre pas à « {request.data.get('shipping_quartier', '')} ». "
                       f"Zones desservies : {names}.")
            else:
                msg = ("Ces boutiques ne livrent pas dans une même zone : "
                       "passez une commande séparée par boutique.")
            return Response({'error': msg, 'zones': [z['name'] for z in zones or []]},
                            status=status.HTTP_400_BAD_REQUEST)

        # 4. Create Order Object (without user if not authenticated)
        # subtotal/shipping_cost/total are never taken from the client — see
        # step 7, which recomputes them from the real items and each
        # vendor's own delivery config before anything is returned.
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
        )
        
        # 5. Process Items from frontend
        errors = []
        processed_items = []
        
        for item_data in items_data:
            product_id = item_data.get('product_id')
            variant_id = item_data.get('variant_id')
            # Le prix (et donc le total payé sur Wave et le reversement au
            # vendeur) vient toujours de la base : le champ `price` envoyé par
            # le navigateur est ignoré, sinon un acheteur pourrait payer
            # 1 FCFA un produit à 15 000.
            try:
                quantity = int(item_data.get('quantity', 1))
            except (TypeError, ValueError):
                quantity = 0
            if quantity < 1:
                errors.append("Quantité invalide")
                continue

            try:
                # Get product with lock to prevent race conditions
                product = Product.objects.select_for_update().get(
                    id=product_id,
                    is_active=True,
                    is_archived=False,
                )

                active_variants = ProductVariant.objects.select_for_update().filter(
                    product=product, is_active=True,
                )
                if variant_id:
                    # La variante doit appartenir à CE produit.
                    variant = active_variants.get(id=variant_id)
                else:
                    candidates = list(active_variants[:2])
                    if len(candidates) != 1:
                        errors.append(f"Choisissez une variante pour {product.name}")
                        continue
                    variant = candidates[0]
                price = variant.selling_price

                # Stock check only — NOT a decrement. Stock is committed later,
                # once we know this order is actually going somewhere: on Wave
                # payment confirmation, or once a cash order starts being
                # prepared (see catalog.services.inventory). Committing here
                # would silently eat stock for carts that are never paid or
                # never fulfilled.
                if variant.stock < quantity:
                    errors.append(f"Stock insuffisant pour {product.name}")
                    continue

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

        # 6b. Some plans (Jànq-bi) restrict buyers to Wave only — no cash on
        # delivery. If any vendor in this order is wave_only and the buyer
        # didn't choose WAVE, reject before totals/notifications go out.
        if payment_method != 'WAVE':
            order_vendor_ids = OrderItem.objects.filter(order=order).values_list('product__vendor_id', flat=True).distinct()
            wave_only_vendor = next(
                (v for v in Vendor.objects.filter(id__in=order_vendor_ids) if v.plan_has_feature('wave_only')),
                None,
            )
            if wave_only_vendor:
                transaction.set_rollback(True)
                return Response(
                    {'error': f"{wave_only_vendor.name} n'accepte que le paiement Wave."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        # 7. Totals (subtotal, delivery fee, total) are always computed here
        # from the real order items and each vendor's own delivery config —
        # never trusted from the client. Trusting a client-supplied
        # shipping_cost is exactly what let a stale flat 2 500 F guess reach
        # every order regardless of what a vendor actually charges (or
        # whether they'd configured a fee at all).
        order.calculate_totals()

        # 4. 🔥 NOTIFICATIONS WHATSAPP (vendeur(s) + client) 🔥
        # One message per distinct vendor represented in the order (each
        # scoped to just their own items), plus one confirmation to the
        # client. Best-effort: never blocks the order response.
        #
        # WAVE orders are still unpaid at this point — their notifications
        # fire from the Wave webhook once payment succeeds
        # (catalog/wave_views.py). Everything else (CASH / COD) confirms now.
        if payment_method != 'WAVE':
            vendor_ids = OrderItem.objects.filter(order=order).values_list('product__vendor_id', flat=True).distinct()
            for vendor in Vendor.objects.filter(id__in=vendor_ids):
                notify_new_order(order, vendor)  # cloche et push de l'espace
                try:
                    whatsapp_service.notify_new_order_vendor(order, vendor)
                except Exception as e:
                    logger.error(f"WhatsApp vendor notification failed for {order.order_number}/{vendor.id}: {e}")
            try:
                whatsapp_service.notify_new_order_client(order)
            except Exception as e:
                logger.error(f"WhatsApp client notification failed for {order.order_number}: {e}")
            # Cash-on-delivery orders enter the delivery queue immediately
            # (the buyer committed to pay the courier). WAVE orders get their
            # Delivery row from the payment webhook instead.
            try:
                from catalog.services import delivery as delivery_svc
                delivery_svc.ensure_delivery(order)
            except Exception as e:
                logger.error(f"ensure_delivery failed for {order.order_number}: {e}")

        # 8. Return success response with warnings if any
        response_data = OrderSerializer(order).data
        if errors:
            response_data['warnings'] = errors

        return Response(response_data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    @transaction.atomic
    def pos_sale(self, request):
        """In-person checkout for a vendor's own physical shop. Unlike
        create() (the public online cart, which can span any vendor and
        starts PENDING/unpaid), this is scoped to ONE vendor's own items and
        is recorded paid + delivered immediately, since cash changes hands
        and the product leaves with the customer on the spot. Mirrors
        create()'s select_for_update() stock-locking loop, but rejects any
        item that isn't this vendor's own product — a cashier can only sell
        their own shop's stock, unlike the multi-vendor online cart."""
        vendor_id = request.data.get('vendor')
        if not vendor_id:
            return Response({'error': 'Le champ vendor est requis'}, status=status.HTTP_400_BAD_REQUEST)
        vendor = get_object_or_404(Vendor, pk=vendor_id)
        require_vendor_access(request.user, vendor, VendorPermission.POS)
        require_feature(vendor, "pos")

        items_data = request.data.get('items') or []
        if not items_data:
            return Response({'error': 'Panier vide'}, status=status.HTTP_400_BAD_REQUEST)

        valid_pos_methods = {PaymentMethod.CASH, PaymentMethod.ORANGE_MONEY, PaymentMethod.WAVE}
        payment_method = request.data.get('payment_method') or PaymentMethod.CASH
        if payment_method not in valid_pos_methods:
            return Response({'error': 'Mode de paiement invalide'}, status=status.HTTP_400_BAD_REQUEST)

        order = Order.objects.create(
            user=request.user,
            channel=OrderChannel.POS,
            customer_name=request.data.get('customer_name') or 'Client au comptoir',
            customer_phone=request.data.get('customer_phone') or '',
            shipping_address='Vente en magasin',
            shipping_city=vendor.name,
            payment_method=payment_method,
            payment_status=PaymentStatus.PAID,
            status=OrderStatus.DELIVERED,
        )

        errors = []
        processed_items = []

        for item_data in items_data:
            product_id = item_data.get('product_id')
            variant_id = item_data.get('variant_id')
            quantity = int(item_data.get('quantity', 1))
            price = Decimal(str(item_data.get('price', 0)))
            # Per-line remise (flat FCFA off this line) — independent of the
            # whole-order `discount` below; OrderItem.save() clamps it to
            # [0, unit_price*quantity] so a typo can't push a line negative.
            line_discount = Decimal(str(item_data.get('discount', 0) or 0))

            try:
                product = Product.objects.select_for_update().get(id=product_id, is_active=True)
                if product.vendor_id != vendor.id:
                    errors.append(f"{product.name} n'appartient pas à cette boutique")
                    continue

                variant = None
                if variant_id:
                    variant = ProductVariant.objects.select_for_update().get(id=variant_id, is_active=True)

                if variant:
                    if variant.stock < quantity:
                        errors.append(f"Stock insuffisant pour {product.name} (variante)")
                        continue
                    variant.stock -= quantity
                    variant.save()
                else:
                    if product.stock < quantity:
                        errors.append(f"Stock insuffisant pour {product.name}")
                        continue
                    product.stock -= quantity
                    product.save()

                order_item = OrderItem.objects.create(
                    order=order, product=product, variant=variant,
                    unit_price=price, quantity=quantity, discount_amount=line_discount,
                    status=OrderStatus.DELIVERED,
                    stock_deducted=True,  # cash already in hand, product already left with the customer
                )
                processed_items.append(order_item)

            except Product.DoesNotExist:
                errors.append(f"Produit introuvable: {product_id}")
            except ProductVariant.DoesNotExist:
                errors.append(f"Variante introuvable: {variant_id}")
            except Exception as e:
                errors.append(f"Erreur lors du traitement: {str(e)}")

        if not processed_items:
            transaction.set_rollback(True)
            return Response(
                {'error': "Aucun article n'a pu être vendu", 'details': errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        order.subtotal = sum((i.line_total for i in processed_items), Decimal('0'))
        order.shipping_cost = 0
        # A flat FCFA discount the cashier can apply at checkout (e.g. a
        # loyalty/negotiated price break) — never negative, never more than
        # the subtotal, so total can't go below 0.
        discount = Decimal(str(request.data.get('discount', 0) or 0))
        discount = max(Decimal('0'), min(discount, order.subtotal))
        order.discount = discount
        order.total = order.subtotal - discount
        order.save()

        # Diankh Bi (commission plan): the vendor took the cash in-shop, so the
        # 6% is recorded as owed and billed later. No-op for 0-commission plans.
        try:
            from catalog.services import commission
            commission.record_pos_commission(order)
        except Exception as e:  # noqa: BLE001
            logger.error(f"POS commission record failed for {order.order_number}: {e}")

        response_data = VendorOrderSerializer(order, context={'request': request, 'vendor_ids': {vendor.id}}).data
        if errors:
            response_data['warnings'] = errors
        return Response(response_data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def send_receipt(self, request, order_number=None):
        """On-demand: sends the vendor's own slice of this order to the
        customer's WhatsApp number, as an alternative/addition to printing."""
        order = self.get_object()
        vendor_id = request.data.get('vendor')
        if not vendor_id:
            return Response({'error': 'Le champ vendor est requis'}, status=status.HTTP_400_BAD_REQUEST)
        vendor = get_object_or_404(Vendor, pk=vendor_id)
        require_vendor_access(request.user, vendor, VendorPermission.POS)

        if not order.customer_phone:
            return Response({'error': 'Aucun numéro client enregistré pour cette vente'}, status=status.HTTP_400_BAD_REQUEST)

        sent = whatsapp_service.notify_receipt(order, vendor)
        return Response({'sent': sent})


class OrderItemViewSet(mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """PATCH-only: a vendor updates the fulfillment status of their own line
    items. No list action — items are only ever discovered via
    OrderViewSet.mine/retrieve, never enumerable directly here."""
    queryset = OrderItem.objects.select_related('order', 'product', 'product__vendor', 'variant')
    serializer_class = OrderItemStatusSerializer
    permission_classes = [IsOrderItemVendorStaffOrAdmin]
    http_method_names = ['patch', 'post', 'options']
    lookup_field = 'pk'

    @transaction.atomic
    def perform_update(self, serializer):
        item = serializer.instance
        old_status = item.status
        wanted = serializer.validated_data.get('status', old_status)
        if wanted != old_status and delivery_svc.item_status_is_delivery_driven(item, wanted):
            raise ValidationError(delivery_svc.DELIVERY_DRIVEN_MESSAGE)
        instance = serializer.save()
        new_status = instance.status
        if new_status == OrderStatus.CANCELLED and old_status != OrderStatus.CANCELLED:
            inventory.restock_item(instance)
        elif old_status == OrderStatus.CANCELLED and new_status != OrderStatus.CANCELLED:
            try:
                inventory.consume_stock_for_item(instance)
            except inventory.InsufficientStockError as e:
                raise ValidationError(str(e))
        instance.order.sync_status_from_items()

    @action(detail=False, methods=["post"], permission_classes=[IsAuthenticated])
    def bulk(self, request):
        """Bulk fulfillment-status update, scoped to the requester's own vendor
        items within the given orders. Ownership enforced by construction —
        any order/item outside the requester's vendor scope contributes
        nothing to the batch, not a 403. Mirrors ProductViewSet.bulk."""
        new_status = request.data.get('status')
        order_ids = request.data.get('order_ids') or []
        valid_statuses = {c[0] for c in OrderStatus.choices}
        if new_status not in valid_statuses:
            raise ValidationError("status invalide.")
        if not isinstance(order_ids, list) or not order_ids:
            raise ValidationError("order_ids doit être une liste non vide.")

        items = OrderItem.objects.filter(
            order_id__in=order_ids,
            product__vendor_id__in=permitted_vendor_ids(request.user, VendorPermission.ORDERS),
        ).select_related('order')

        affected = 0
        touched_orders = {}
        with transaction.atomic():
            for item in items:
                old_status = item.status
                if old_status == new_status:
                    continue
                if delivery_svc.item_status_is_delivery_driven(item, new_status):
                    raise ValidationError(delivery_svc.DELIVERY_DRIVEN_MESSAGE)
                item.status = new_status
                item.save(update_fields=['status', 'updated_at'])
                if new_status == OrderStatus.CANCELLED and old_status != OrderStatus.CANCELLED:
                    inventory.restock_item(item)
                elif old_status == OrderStatus.CANCELLED and new_status != OrderStatus.CANCELLED:
                    try:
                        inventory.consume_stock_for_item(item)
                    except inventory.InsufficientStockError as e:
                        raise ValidationError(str(e))
                touched_orders[item.order_id] = item.order
                affected += 1
            for order in touched_orders.values():
                order.sync_status_from_items()

        return Response({'action': 'set_status', 'affected': affected})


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


@api_view(['POST'])
def shipping_estimate(request):
    """Live delivery-fee preview for the cart/checkout pages — mirrors
    Order.calculate_totals()'s logic exactly (catalog.services.shipping) so
    what a buyer sees before submitting matches what the order is actually
    charged. Not authoritative on its own: the real order still recomputes
    this itself from the items it actually created."""
    items = request.data.get('items', [])
    quartier = request.data.get('quartier', '')

    subtotal = Decimal('0')
    vendor_ids = set()
    for item in items:
        product_id = item.get('product_id')
        variant_id = item.get('variant_id')
        quantity = int(item.get('quantity', 1))
        try:
            product = Product.objects.select_related('vendor').get(id=product_id)
        except (Product.DoesNotExist, ValueError, TypeError):
            continue
        vendor_ids.add(product.vendor_id)
        # Même règle de prix que la création de commande (OrderViewSet.create).
        variants = ProductVariant.objects.filter(product=product, is_active=True)
        variant = None
        if variant_id:
            try:
                variant = variants.get(id=variant_id)
            except (ProductVariant.DoesNotExist, ValueError, TypeError, DjangoValidationError):
                variant = None
        else:
            candidates = list(variants[:2])
            variant = candidates[0] if len(candidates) == 1 else None
        price = variant.selling_price if variant else product.min_price
        subtotal += Decimal(str(price)) * max(quantity, 0)

    fee, to_be_discussed = compute_shipping(vendor_ids, quartier=quartier)
    wave_fee, wave_total = wave_svc.checkout_amounts(subtotal)
    zones = available_zones(vendor_ids)
    return Response({
        # Zones choisies par la boutique (null : pas de restriction).
        'zones': None if zones is None else [
            {'name': z['name'], 'fee': None if z['fee'] is None else str(z['fee'])} for z in zones
        ],
        'fee': str(fee),
        'to_be_discussed': to_be_discussed,
        'subtotal': str(subtotal),
        # Ce que Wave demandera vraiment : produits + frais de paiement.
        'wave_fee': str(wave_fee),
        'wave_total': str(wave_total),
    })
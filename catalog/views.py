from rest_framework import viewsets
from rest_framework.filters import SearchFilter, OrderingFilter
from rest_framework.decorators import api_view
from rest_framework.response import Response
from django.http import JsonResponse
from rest_framework import status
from .models import (
    Category, Product, ProductVariant, 
    Fournisseur, GammeDeProduit, Cart, CartItem, Order, OrderItem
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
)
from django.db.models import Q, Count
from rest_framework.pagination import PageNumberPagination
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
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
    serializer_class = ProductSerializer
    pagination_class = StandardResultsSetPagination
    # filterset_class = ProductFilter
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'price', 'created_at']
    lookup_field = 'slug'
    
    # FIXED: Added ordering to avoid pagination warning
    queryset = Product.objects.filter(is_active=True).select_related(
        'category', 'fournisseur'
    ).prefetch_related(
        'variants'
    ).order_by('-created_at')  # Add default ordering

    def get_queryset(self):
        """
        Override to efficiently filter products by category and its descendants.
        """
        queryset = self.queryset
        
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
        
        if min_price or max_price:
            price_filter = Q()
            if min_price:
                try:
                    price_filter &= Q(min_price__gte=float(min_price))
                except (ValueError, TypeError):
                    pass
            if max_price:
                try:
                    price_filter &= Q(min_price__lte=float(max_price))
                except (ValueError, TypeError):
                    pass
            queryset = queryset.filter(price_filter)
        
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
        ordering = self.request.query_params.get('ordering')
        if ordering:
            queryset = queryset.order_by(ordering)
        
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

class ProductVariantViewSet(viewsets.ModelViewSet):
    serializer_class = ProductVariantSerializer
    
    def get_queryset(self):
        return ProductVariant.objects.filter(is_active=True).select_related('product')
    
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
    permission_classes = [AllowAny]
    lookup_field = 'order_number'
    
    def get_queryset(self):
        if self.request.user.is_authenticated:
            return Order.objects.filter(user=self.request.user).prefetch_related('items')
        return Order.objects.none()
    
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
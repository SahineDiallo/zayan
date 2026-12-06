// frontend/src/lib/api.ts

import type { Vendor } from '@/src/hooks/useVendor';
import type { ResolvedPage } from '@/src/lib/storefront/types';

// Must match the hostname the app itself is served from (localhost), not 127.0.0.1 -
// see apiClient.ts for why (cross-site cookie behavior).
export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
/**
 * Origine de Django (API_URL sans /api) : ses vues /categories/… sont servies
 * hors de /api. En production, même domaine que le site (nginx les lui envoie).
 */
const DJANGO_URL = API_URL.replace(/\/api\/?$/, '');

// ==========================================
// 1. INTERFACES
// ==========================================

// Recursive Category Structure (Matches Django Backend)
export interface CategoryNode {
  pkId: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  children?: CategoryNode[];
}


export interface Category {
  pkId: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  children?: Category[];
}


export interface Unit {
  pkId: string;
  name: string;
  abbreviation: string;
}

export interface ProductAttributeValue {
  pkId: string;
  value: string;
  attribute_name: string;
}

export interface ProductAttribute {
  pkId: string;
  name: string;
  values: ProductAttributeValue[];
}

export interface ProductImage {
  pkId: string;
  image: string;
  position: number;
}

export interface ProductVideo {
  pkId: string;
  tiktok_url: string;
  position: number;
}

// Product Structure (Matches Django Backend)
export interface Product {
  pkId: string;
  name: string;
  slug: string;
  description: string;
  ingredients?: string;
  sku?: string;
  product_type?: 'SIMPLE' | 'VARIABLE';
  stock?: number;
  fournisseur: Supplier | null;
  category: CategoryNode;
  vendor?: Vendor | null;
  unit?: Unit | null;
  images?: ProductImage[];
  videos?: ProductVideo[];
  variants: ProductVariant[];
  min_price: number | string;
  image: string | null;
  created_at: string;
  is_new?: boolean;
  is_best_seller?: boolean;
  is_gamme?: boolean;
  is_active?: boolean;
  is_archived?: boolean;
}

export interface Location {
  pkId: string;
  name: string;
  parent: { pkId: string; name: string } | null;
  has_children: boolean;
  variant_count: number;
}

export interface ProductVariant {
  pkId: string;
  sku: string;
  barcode: string | null;
  price: number;
  promo_price: number | null;
  stock: number;
  size: string | null;
  color: string | null;
  location: Location | null;
  attribute_values?: ProductAttributeValue[];
  image: string | null;
  is_active?: boolean;
}

export interface Supplier {
  pkId: string;
  name: string;
  logo: string | null;
  website: string | null;
  description: string | null;
}

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

export type OrderChannel = 'ONLINE' | 'POS';

// The subset of PaymentMethod values the POS/Ventes UI actually offers —
// the model has a couple of legacy values (CARD/MOBILE/TRANSFER) never
// exposed in any current UI, online or in-person.
export type PosPaymentMethod = 'CASH' | 'ORANGE_MONEY' | 'WAVE';

export interface OrderItem {
  pkId: string;
  product: string;
  variant: string | null;
  product_name: string;
  product_sku: string;
  variant_details: string;
  unit_price: number;
  quantity: number;
  // Flat FCFA off this one line — independent of the whole-order discount.
  // line_total already nets this out (unit_price * quantity - discount_amount).
  discount_amount: number;
  line_total: number;
  status: OrderStatus;
  status_display: string;
}

export type OrderPaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';

export interface VendorOrder {
  pkId: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  shipping_city: string;
  shipping_region: string;
  shipping_quartier: string;
  payment_method: string;
  payment_method_display: string;
  // Independent of `status` (delivery/fulfillment) — see OrderStatusBadge
  // vs PaymentStatusBadge. Cash-on-delivery is the one case the two are
  // ever linked: payment_status auto-flips to PAID the moment the order
  // reaches DELIVERED (Order.sync_status_from_items on the backend).
  payment_status: OrderPaymentStatus;
  payment_status_display: string;
  status: OrderStatus;
  status_display: string;
  channel: OrderChannel;
  channel_display: string;
  created_at: string;
  items: OrderItem[];
  vendor_total: number;
}

export interface VendorStatusBreakdownEntry {
  status: OrderStatus;
  status_display: string;
  count: number;
}

export interface VendorDailyStat {
  date: string;
  order_count: number;
  revenue: number;
  customer_count: number;
}

export interface VendorDimensionSlice {
  label: string;
  revenue: number;
}

export interface VendorTrendEntry {
  change_pct: number | null;
}

export interface VendorTrends {
  total_orders: VendorTrendEntry;
  total_revenue: VendorTrendEntry;
  average_order_value: VendorTrendEntry;
  total_customers: VendorTrendEntry;
  total_discounts: VendorTrendEntry;
  total_tax: VendorTrendEntry;
  total_returns: VendorTrendEntry;
  total_shipping: VendorTrendEntry;
}

export interface VendorStats {
  start_date: string | null;
  end_date: string | null;
  total_orders: number;
  total_revenue: number;
  pending_orders: number;
  average_order_value: number;
  total_customers: number;
  total_discounts: number;
  total_tax: number;
  total_shipping: number;
  total_returns: number;
  status_breakdown: VendorStatusBreakdownEntry[];
  daily: VendorDailyStat[];
  by_quartier: VendorDimensionSlice[];
  by_category: VendorDimensionSlice[];
  trends: VendorTrends | null;
}

export type VendorStatsRange = '7' | '30' | '90' | 'all';

export type StockStatus = 'out' | 'low' | 'ok';

export interface InventoryRow {
  pkId: string;
  product_pkId: string;
  product_slug: string;
  product_name: string;
  product_image: string | null;
  sku: string;
  variant_details: string;
  location: string;
  stock: number;
  price: number;
  avg_monthly_sales: number;
  months_remaining: number | null;
  stock_value: number;
  stock_status: StockStatus;
}

export interface InventorySummary {
  total_units_in_stock: number;
  total_stock_value: number;
  out_of_stock_count: number;
  low_stock_count: number;
}

export interface InventoryResponse {
  count: number;
  total_pages?: number;
  current_page?: number;
  next: string | null;
  previous: string | null;
  results: InventoryRow[];
  summary: InventorySummary;
}

// API Response Wrapper (Django Pagination)
export interface PaginatedResponse {
  count: number;
  total_pages?: number;
  current_page?: number;
  next: string | null;
  previous: string | null;
  results: Product[];
}

// ==========================================
// 2. FETCH FUNCTIONS
// ==========================================

/**
 * Fetches the full Category Tree (Root Categories with nested Children)
 * Endpoint: /api/categories/tree/
 */
export async function getCategoryTree(): Promise<CategoryNode[]> {
  const res = await fetch(`${DJANGO_URL}/categories/tree/`);
  if (!res.ok) throw new Error('Failed to fetch category tree');
  return res.json();
}


/** Adresse de l'arbre des catégories (ou du sous-arbre de l'une d'elles), servi par Django hors de /api. */
export const subCategoriesUrl = (slug?: string): string =>
  slug ? `${DJANGO_URL}/categories/${slug}/subtree/` : `${DJANGO_URL}/categories/tree/`;

export const getSubCategories = async (slug?: string): Promise<any> => {
  const url = subCategoriesUrl(slug);

  const response = await fetch(url);
  if (!response.ok) throw new Error('Failed to fetch categories');
  return response.json();
};

// Current: Only gets products from direct category
export interface ProductFilters {
  page?: number;
  page_size?: number;
  categories?: string[];
  subcategories?: string[];
  search?: string;
  min_price?: number;
  max_price?: number;
  ordering?: string;
  promo?: boolean;
  vendor?: string;
  is_new?: boolean;
  is_best_seller?: boolean;
  is_gamme?: boolean;
  // Don't include category here - it's separate
}

// frontend/src/lib/api.ts - UPDATE getProducts

/** Adresse d'une liste de produits de l'API, pour getProducts et pour le serveur (lib/marketplaceData.ts). */
export const productsUrl = (
  level1Category: string | undefined,
  filters: ProductFilters = {}
): string => {
  // Build query string
  const queryParams = new URLSearchParams();
  
  // ✅ Only add category if provided
  if (level1Category) {
    queryParams.append('category', level1Category);
  }
  
  // ✅ Page and page size
  if (filters.page) {
    queryParams.append('page', filters.page.toString());
  }
  
  const pageSize = filters.page_size || 24;
  queryParams.append('page_size', pageSize.toString());
  
  // ✅ Additional categories filter
  if (filters.categories && filters.categories.length > 0) {
    const categoriesString = filters.categories.join(',');
    queryParams.append('categories', categoriesString);
  }
  
  // ✅ Subcategories filter
  if (filters.subcategories && filters.subcategories.length > 0) {
    const subcategoriesString = filters.subcategories.join(',');
    queryParams.append('subcategories', subcategoriesString);
  }
  
  // ✅ Search
  if (filters.search) {
    queryParams.append('search', filters.search);
  }
  
  // ✅ Price range
  if (filters.min_price !== undefined) {
    queryParams.append('min_price', filters.min_price.toString());
  }
  if (filters.max_price !== undefined) {
    queryParams.append('max_price', filters.max_price.toString());
  }
  
  // ✅ Ordering
  if (filters.ordering) {
    queryParams.append('ordering', filters.ordering);
  }

  // ✅ Promotions / discounted only
  if (filters.promo) {
    queryParams.append('promo', '1');
  }

  // ✅ Scope to one vendor's storefront catalog
  if (filters.vendor) {
    queryParams.append('vendor', filters.vendor);
  }

  // ✅ Curated homepage sections (Featured / Nouveautés / Meilleures ventes)
  if (filters.is_new) {
    queryParams.append('is_new', '1');
  }
  if (filters.is_best_seller) {
    queryParams.append('is_best_seller', '1');
  }
  if (filters.is_gamme) {
    queryParams.append('is_gamme', '1');
  }

  return `${API_URL}/products/?${queryParams.toString()}`;
};

export const getProducts = async (
  level1Category?: string | undefined,   // ✅ Make it optional
  filters: ProductFilters = {}
): Promise<any> => {
  console.log('📡 getProducts called with:', {
    level1Category,
    filters
  });
  
  const url = productsUrl(level1Category, filters);
  
  const response = await fetch(url);
  
  if (!response.ok) {
    const errorText = await response.text();
    console.error('❌ API Error:', errorText);
    throw new Error(`Failed to fetch products: ${response.status}`);
  }
  
  const data = await response.json();
  console.log('✅ Fetched products:', data.results?.length || 0);
  
  return data;
};

export interface ProductDetail extends Product {
  variants: ProductVariant[];
  fournisseur: Supplier | null;
  category: CategoryNode;
  description: string;
  ingredients?: string;
}

export async function getProductBySlug(slug: string): Promise<ProductDetail> {
  const url = `${API_URL}/products/${slug}/`;
  
  console.log('📡 Fetching product:', url);
  
  const response = await fetch(url);
  
  if (!response.ok) {
    throw new Error(`Failed to fetch product: ${response.status}`);
  }
  
  const data = await response.json();
  console.log('✅ Product data:', data);
  
  return data;
}

// Fiche d'un produit, lue par le serveur (site d'une boutique :
// app/boutiques/[slug]/produits/[produit]). null : produit inconnu ou non
// publié, la page répond 404. Toute autre erreur remonte (page d'erreur).
export async function getProductDetail(slug: string): Promise<ProductDetail | null> {
  const response = await fetch(`${API_URL}/products/${encodeURIComponent(slug)}/`, { cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Failed to fetch product: ${response.status}`);
  }
  return response.json();
}

// Vitrine publique d'une boutique, lue par le serveur (app/boutiques/[slug]).
// null : boutique inconnue ou non publique (en attente, éteinte, abonnement
// impayé), la page répond 404. Toute autre erreur remonte (page d'erreur).
/** Accueil publié d'une boutique, résolu par le serveur (storefront/resolve.py). */
export async function getShopStorefront(slug: string): Promise<ResolvedPage | null> {
  const response = await fetch(`${API_URL}/public/shops/${encodeURIComponent(slug)}/storefront/`, { cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Failed to fetch storefront: ${response.status}`);
  return response.json();
}

export async function getVendorStorefront(slug: string): Promise<Vendor | null> {
  const url = `${API_URL}/vendors/${encodeURIComponent(slug)}/`;
  const response = await fetch(url, { cache: 'no-store' });

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Failed to fetch vendor: ${response.status}`);
  }

  return response.json();
}

// Boutiques publiques, pour le plan du site (app/sitemap.ts). Mis en cache
// une heure : une nouvelle boutique y apparaît au plus tard une heure après.
export async function getPublicVendorSlugs(): Promise<string[]> {
  const response = await fetch(`${API_URL}/public/vendor-sitemap/`, { next: { revalidate: 3600 } });
  if (!response.ok) {
    throw new Error(`Failed to fetch vendor sitemap: ${response.status}`);
  }
  const vendors: { slug: string }[] = await response.json();
  return vendors.map((v) => v.slug);
}

export interface SitemapProduct {
  slug: string;
  /** Slug de sa boutique. */
  vendor: string;
  /** Dernière modification du produit ou de ses variantes (ISO 8601). */
  updated_at: string;
}

// Fiches produit publiques pour le plan du site (app/sitemap.ts) : toutes, ou
// celles d'une boutique. Mis en cache une heure, comme la liste des boutiques.
export async function getPublicProductSitemap(shopSlug?: string): Promise<SitemapProduct[]> {
  const query = shopSlug ? `?boutique=${encodeURIComponent(shopSlug)}` : '';
  const response = await fetch(`${API_URL}/public/product-sitemap/${query}`, { next: { revalidate: 3600 } });
  if (!response.ok) {
    throw new Error(`Failed to fetch product sitemap: ${response.status}`);
  }
  return response.json();
}

export interface VendorCategoryTile {
  pkId: string;
  name: string;
  slug: string;
  image: string | null;
  product_count: number;
}

// Powers the Cosmika theme's category showcase — the real categories this
// vendor's own products belong to, not a global/site-wide list.
export async function getVendorCategories(slug: string): Promise<VendorCategoryTile[]> {
  const url = `${API_URL}/vendors/${slug}/categories/`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Failed to fetch vendor categories: ${response.status}`);
  }

  return response.json();
}

// Same nested shape as useCategoryData's Category (pkId, name, slug,
// children, ...) — redeclared here rather than imported to avoid a
// circular import (useCategoryData itself imports from this module).
export interface VendorCategoryTreeNode {
  pkId: string;
  name: string;
  slug: string;
  description: string;
  image: string | null;
  product_count: number;
  children: VendorCategoryTreeNode[];
}

// Powers the shop page's "Tous les produits" sidebar filter — pruned to
// only the branches where this vendor actually has an active product, so
// a perfume-only shop's sidebar never lists an unrelated category like
// "Cheveux".
export async function getVendorCategoriesTree(slug: string): Promise<{ children: VendorCategoryTreeNode[] }> {
  const url = `${API_URL}/vendors/${slug}/categories-tree/`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Failed to fetch vendor category tree: ${response.status}`);
  }

  return response.json();
}

export interface CartItem {
  pkId: string;
  product: {
    pkId: string;
    name: string;
    slug: string;
    min_price: number;
    image: string | null;
  };
  variant: {
    pkId: string;
    sku: string;
    size: string | null;
    color: string | null;
  } | null;
  quantity: number;
  unit_price: number;
  line_total: number;
  variant_display: string;
  created_at: string;
}

export interface CartData {
  pkId: string;
  items: CartItem[];
  total_items: number;
  subtotal: number;
  shipping_cost: number;
  total: number;
  created_at: string;
  updated_at: string;
}

export async function getCurrentCart(): Promise<CartData> {
  // We use the 'current' endpoint defined in your ViewSet
  const url = `${process.env.NEXT_PUBLIC_API_URL}/cart/current/`;
  
  console.log('🛒 Fetching current cart:', url);
  
  const response = await fetch(url, {
    // Note: If you have authentication cookies, they are sent automatically.
    // If using anonymous sessions, the browser handles the session cookie.
    credentials: 'include', 
    cache: 'no-store', // Always get fresh cart data
  });
  
  if (!response.ok) {
    // If the cart doesn't exist yet (404), return an empty cart structure
    if (response.status === 404) {
      return {
        pkId: '',
        items: [],
        total_items: 0,
        subtotal: 0,
        shipping_cost: 0,
        total: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
    }
    throw new Error(`Failed to fetch cart: ${response.status}`);
  }
  
  const data = await response.json();
  console.log('✅ Cart data:', data);
  
  return data;
}

export const getCookie = (name: string): string | null => {
  // This only works in the browser
  if (typeof document === 'undefined') return null;
  
  const cookies = document.cookie.split(';');
  for (const cookie of cookies) {
    const [cookieName, cookieValue] = cookie.trim().split('=');
    if (cookieName === name) {
      return decodeURIComponent(cookieValue);
    }
  }
  return null;
};
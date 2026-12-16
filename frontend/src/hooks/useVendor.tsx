import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import { useSession } from '@/src/hooks/useSession';

export type VendorStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface VendorDeliveryZone {
  id: string;
  zone_name: string;
  fee: string;
}

export type StorefrontTemplateId = 'MINIMAL' | 'SPLIT' | 'EDITORIAL' | 'COSMIKA' | 'PANORAMA' | 'VITRINE';

export interface FeaturedProductMini {
  pkId: string;
  name: string;
  slug: string;
  image: string | null;
  min_price: number | string | null;
}

export interface VendorBannerMini {
  id: string;
  image: string;
  position: number;
}

export interface VendorTestimonialMini {
  id: string;
  author_name: string;
  quote: string;
  rating: number;
}

export interface VendorMyPermissions {
  is_owner: boolean;
  products: boolean;
  orders: boolean;
  settings: boolean;
  storefront: boolean;
  pos: boolean;
  expenses: boolean;
}

export type PlanCode = 'DIANKH_BI' | 'LINGUERE' | 'DALINCOR' | 'WURUS';
export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED';

export interface VendorPlanInfo {
  code: PlanCode;
  name: string;
  tagline: string;
  accent: 'rose' | 'gold';
  price_month: number;
  price_year: number | null;
  support: string;
}

export interface VendorPlanFeatures {
  pos: boolean;
  pos_only?: boolean;
  clients_page?: boolean;
  invoicing?: boolean;
  expenses?: boolean;
  wave_only?: boolean;
  priority_support?: boolean;
}

export interface VendorPlanLimits {
  products: number | null;
  staff_seats: number | null;
  storefront_themes: string[];
  banners: number | null;
  testimonials: number | null;
  featured_products: number | null;
  stock_locations: number | null;
  delivery_zones: number | null;
  assistant_messages?: number | null;
}

/** Usage compté et limite de l'offre (null = illimité), lu par le menu et les bandeaux. */
export interface PlanUsageEntry {
  used: number;
  limit: number | null;
}

export type VendorPlanUsage = Record<'products' | 'staff_seats' | 'stock_locations' | 'assistant_messages', PlanUsageEntry>;

export interface Vendor {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  banner: string | null;
  description: string;
  phone: string;
  email: string;
  wave_number: string;
  whatsapp_number: string;
  ninea: string;
  rccm: string;
  legal_address: string;
  default_tva_rate: string;
  default_delivery_fee: string;
  is_active: boolean;
  delivery_zones: VendorDeliveryZone[];
  status: VendorStatus;
  rejection_reason: string;
  commission_rate: string | null;
  plan: PlanCode;
  subscription_status: SubscriptionStatus;
  plan_billing_period: 'MONTH' | 'YEAR';
  trial_ends_at: string | null;
  trial_days_left: number;
  paid_until: string | null;
  inscription_paid_at: string | null;
  commission_owed: number;
  plan_info: VendorPlanInfo;
  plan_features: VendorPlanFeatures;
  plan_limits: VendorPlanLimits;
  plan_usage: VendorPlanUsage;
  storefront_template: StorefrontTemplateId;
  storefront_headline: string;
  storefront_subheadline: string;
  featured_products: FeaturedProductMini[];
  banners: VendorBannerMini[];
  testimonials: VendorTestimonialMini[];
  my_permissions: VendorMyPermissions | null;
  /** Familles proposées à l'ajout d'un produit (ids de catégories racines) ; vide : toutes. */
  product_families?: string[];
  created_at: string;
  updated_at: string;
}

async function fetchMine(): Promise<Vendor | null> {
  const vendors = await apiClient.get<Vendor[]>('/vendors/mine/');
  return vendors[0] ?? null;
}

export function useVendor() {
  const { isAuthenticated } = useSession();
  const { data, error, isLoading, mutate } = useSWR<Vendor | null>(
    isAuthenticated ? 'vendor-mine' : null,
    fetchMine,
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  return {
    vendor: data ?? null,
    isLoading: isAuthenticated ? isLoading : false,
    error,
    refresh: () => mutate(),
  };
}

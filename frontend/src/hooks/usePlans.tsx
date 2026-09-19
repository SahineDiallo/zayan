'use client';

import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export type PlanCode = 'DIANKH_BI' | 'LINGUERE' | 'DALINCOR' | 'WURUS';
export type BillingPeriod = 'MONTH' | 'YEAR';
export type PlanBilling = 'ONCE' | 'RECURRING';

export interface PlanLimits {
  products: number | null;
  staff_seats: number | null;
  storefront_templates: string[];
  banners: number | null;
  testimonials: number | null;
  featured_products: number | null;
  stock_locations: number | null;
  delivery_zones: number | null;
}

export interface PlanFeatures {
  analytics: 'basic' | 'full';
  pos: boolean;
  pos_only?: boolean;
  advanced_analytics: boolean;
  export: boolean;
  custom_domain: boolean;
  marketplace_boost: boolean;
}

export interface Plan {
  code: PlanCode;
  name: string;
  tagline: string;
  billing: PlanBilling;
  price_once: number | null;
  price_month: number | null;
  price_year: number | null;
  annual_months_billed: number | null;
  commission_rate: number;
  recommended: boolean;
  accent: 'rose' | 'gold';
  trial_days: number;
  support: string;
  highlights: string[];
  limits: PlanLimits;
  features: PlanFeatures;
}

const fetchPlans = () => apiClient.get<Plan[]>('/plans/');

export function usePlans() {
  const { data, error, isLoading } = useSWR<Plan[]>('plans', fetchPlans, {
    revalidateOnFocus: false,
  });
  return { plans: data ?? [], isLoading, error };
}

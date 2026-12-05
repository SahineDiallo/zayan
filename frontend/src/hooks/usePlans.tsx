'use client';

import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export type PlanCode = 'DIANKH_BI' | 'LINGUERE' | 'DALINCOR' | 'WURUS';
export type BillingPeriod = 'MONTH' | 'YEAR';
export type PlanBilling = 'FREE' | 'RECURRING';

export interface PlanLimits {
  products: number | null;
  staff_seats: number | null;
  storefront_templates: string[];
  banners: number | null;
  testimonials: number | null;
  featured_products: number | null;
  stock_locations: number | null;
  delivery_zones: number | null;
  assistant_messages: number | null;
}

export interface PlanFeatures {
  pos: boolean;
  pos_only?: boolean;
  clients_page: boolean;
  invoicing: boolean;
  expenses: boolean;
  wave_only: boolean;
  priority_support: boolean;
}

/** Une ligne du tableau comparatif : mêmes libellés, même ordre pour chaque offre. */
export interface PlanComparisonRow {
  label: string;
  value: string;
}

export interface Plan {
  code: PlanCode;
  name: string;
  /** « Je vends en ligne », « J'ai une boutique »… */
  audience: string;
  tagline: string;
  billing: PlanBilling;
  /** 0 pour Jànq-bi (gratuite). */
  price_month: number | null;
  price_year: number | null;
  annual_months_billed: number | null;
  commission_rate: number;
  recommended: boolean;
  accent: 'rose' | 'gold';
  /** Offre de l'essai offert à l'inscription (la même pour toutes les offres). */
  trial_plan: PlanCode;
  trial_days: number;
  support: string;
  highlights: string[];
  limits: PlanLimits;
  features: PlanFeatures;
  comparison: PlanComparisonRow[];
}

const fetchPlans = () => apiClient.get<Plan[]>('/plans/');

export function usePlans() {
  const { data, error, isLoading } = useSWR<Plan[]>('plans', fetchPlans, {
    revalidateOnFocus: false,
  });
  return { plans: data ?? [], isLoading, error };
}

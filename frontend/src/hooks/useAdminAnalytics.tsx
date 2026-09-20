'use client';

import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export interface PlanMixRow { plan: string; name: string; active: number; mrr: number }

export interface AnalyticsOverview {
  as_of: string;
  mrr: number;
  arr: number;
  arpa: number;
  counts: { active: number; trialing: number; past_due: number; canceled: number; total: number };
  trial_mrr: number;
  trials_ending_7d: number;
  renewals_7d: number;
  revenue_month: number;
  revenue_total: number;
  new_mrr_month: number;
  churned_mrr_month: number;
  net_new_mrr_month: number;
  churn_rate_month: number | null;
  trial_conversion_rate: number | null;
  plan_mix: PlanMixRow[];
  gmv_month: number;
}

export interface TimeseriesRow {
  month: string;
  mrr: number;
  active: number;
  new: number;
  churned: number;
  new_mrr: number;
  churned_mrr: number;
  revenue: number;
}

export interface Contact {
  name: string; slug: string;
  phone: string; whatsapp: string; email: string;
  last_reminded_at: string | null;
}
export interface RelanceRow extends Contact {
  vendor_id: string;
  plan: string;
  plan_name: string;
  price_month: number;
  ended_at?: string;
  days_overdue?: number | null;
  last_payment_at?: string | null;
  trial_ends_at?: string;
  paid_until?: string;
  days_left?: number;
}
export interface FailedPaymentRow {
  id: string; vendor: string; vendor_id: string; amount: number;
  plan: string; billing_period: string; status: string; created_at: string;
}
export interface FailedSweepRow {
  id: string; vendor: string; amount: number;
  payout_status: string; payout_error: string; paid_at: string | null;
}
export interface Relances {
  past_due: RelanceRow[];
  trial_ending: RelanceRow[];
  renewals_upcoming: RelanceRow[];
  failed_payments: FailedPaymentRow[];
  failed_sweeps: FailedSweepRow[];
}

export interface PaymentRow {
  id: string; vendor: string; vendor_slug: string;
  plan: string; billing_period: string; amount: number;
  status: string; is_renewal: boolean;
  wave_transaction_id: string;
  payout_status: string; payout_wave_id: string; payout_msisdn: string;
  period_start: string | null; period_end: string | null;
  paid_at: string | null; created_at: string;
}

const get = <T,>(url: string) => apiClient.get<T>(url);

export const useAnalyticsOverview = () =>
  useSWR<AnalyticsOverview>('/admin/analytics/overview/', get, { revalidateOnFocus: false });

export const useAnalyticsTimeseries = (months = 12) =>
  useSWR<TimeseriesRow[]>(`/admin/analytics/timeseries/?months=${months}`, get, { revalidateOnFocus: false });

export const useRelances = () =>
  useSWR<Relances>('/admin/analytics/relances/', get, { revalidateOnFocus: false });

export const usePayments = (params: { status?: string; plan?: string; limit?: number; offset?: number } = {}) => {
  const q = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)]),
  ).toString();
  return useSWR<{ total: number; limit: number; offset: number; results: PaymentRow[] }>(
    `/admin/analytics/payments/${q ? `?${q}` : ''}`, get, { revalidateOnFocus: false },
  );
};

export const sendRelance = (vendorId: string) =>
  apiClient.post<{ sent: boolean; last_reminded_at: string }>(`/admin/analytics/relance/${vendorId}/`);

export const retrySweep = (paymentId: string) =>
  apiClient.post<{ payout_status: string; payout_wave_id: string; payout_error: string }>(
    `/admin/analytics/sweep/${paymentId}/`,
  );

export interface AdminOrderRow {
  order_number: string;
  customer_name: string;
  customer_phone: string;
  vendors: string[];
  channel: string;
  status: string;
  status_display: string;
  payment_status: string;
  payment_method: string;
  total: number;
  item_count: number;
  created_at: string;
}

export const useAdminOrders = (params: {
  status?: string; payment_method?: string; vendor?: string;
  start_date?: string; end_date?: string; search?: string; limit?: number; offset?: number;
} = {}) => {
  const q = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)]),
  ).toString();
  return useSWR<{ total: number; limit: number; offset: number; results: AdminOrderRow[] }>(
    `/admin/analytics/orders/${q ? `?${q}` : ''}`, get, { revalidateOnFocus: false },
  );
};

export interface AdminVendorRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  plan_name: string;
  status: string;
  is_active: boolean;
  subscription_status: string;
  phone: string;
  email: string;
  created_at: string;
}

export const useAdminVendors = (params: {
  plan?: string; status?: string; search?: string; limit?: number; offset?: number;
} = {}) => {
  const q = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)]),
  ).toString();
  return useSWR<{ total: number; limit: number; offset: number; results: AdminVendorRow[] }>(
    `/admin/analytics/vendors/${q ? `?${q}` : ''}`, get, { revalidateOnFocus: false },
  );
};

export const toggleVendorActive = (vendorId: string) =>
  apiClient.post<{ id: string; is_active: boolean }>(`/admin/analytics/vendors/${vendorId}/toggle-active/`);

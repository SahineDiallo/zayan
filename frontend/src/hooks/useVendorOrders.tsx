import useSWR, { useSWRConfig } from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import { useSession } from '@/src/hooks/useSession';
import type { VendorOrder, OrderStatus, OrderChannel, PosPaymentMethod } from '@/src/lib/api';

interface UseVendorOrdersParams {
  page?: number;
  search?: string;
  status?: OrderStatus | '';
  channel?: OrderChannel | '';
  paymentMethod?: PosPaymentMethod | '';
  startDate?: string;
  endDate?: string;
  ordering?: string;
  category?: string;
}

interface PaginatedOrders {
  count: number;
  total_pages?: number;
  next: string | null;
  previous: string | null;
  results: VendorOrder[];
}

interface FetchMineResult {
  orders: VendorOrder[];
  count: number;
  totalPages: number;
}

async function fetchMine(params: UseVendorOrdersParams): Promise<FetchMineResult> {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.search) qs.set('search', params.search);
  if (params.status) qs.set('status', params.status);
  if (params.channel) qs.set('channel', params.channel);
  if (params.paymentMethod) qs.set('payment_method', params.paymentMethod);
  if (params.startDate) qs.set('start_date', params.startDate);
  if (params.endDate) qs.set('end_date', params.endDate);
  if (params.ordering) qs.set('ordering', params.ordering);
  if (params.category) qs.set('category', params.category);
  const query = qs.toString();

  const data = await apiClient.get<PaginatedOrders | VendorOrder[]>(`/orders/mine/${query ? `?${query}` : ''}`);
  if (Array.isArray(data)) {
    return { orders: data, count: data.length, totalPages: 1 };
  }
  return { orders: data.results, count: data.count, totalPages: data.total_pages ?? 1 };
}

// No push/WebSocket infra exists yet, so new-order awareness is polling-based.
const POLL_INTERVAL_MS = 45_000;

export function useVendorOrders(params: UseVendorOrdersParams = {}) {
  const { isAuthenticated } = useSession();
  const { mutate: globalMutate } = useSWRConfig();
  const { data, error, isLoading, mutate } = useSWR(
    isAuthenticated
      ? [
          'orders-mine', params.page, params.search, params.status, params.channel,
          params.paymentMethod, params.startDate, params.endDate, params.ordering, params.category,
        ]
      : null,
    () => fetchMine(params),
    { revalidateOnFocus: false, shouldRetryOnError: false, refreshInterval: POLL_INTERVAL_MS }
  );

  return {
    orders: data?.orders ?? [],
    count: data?.count ?? 0,
    totalPages: data?.totalPages ?? 1,
    isLoading: isAuthenticated ? isLoading : false,
    error,
    // Revalidates every cached param combination (search/filter/page variants
    // the user has visited), not just the one currently bound to this hook
    // instance — otherwise switching back to a previously-viewed filter after
    // a bulk status change would silently serve stale cached data.
    refresh: () => {
      mutate();
      return globalMutate((key) => Array.isArray(key) && key[0] === 'orders-mine');
    },
  };
}

interface ChannelMetrics {
  revenue: number;
  count: number;
}

interface SalesSummary {
  total: ChannelMetrics;
  online: ChannelMetrics;
  pos: ChannelMetrics;
  // Only present when both startDate and endDate were passed — the backend
  // has no well-defined "previous period" otherwise, so this is null rather
  // than a fabricated comparison.
  previous: { total: ChannelMetrics; online: ChannelMetrics; pos: ChannelMetrics } | null;
}

// Percent change vs the previous period, or null when there's nothing to
// compare against (no previous data, or the previous value was zero).
export function deltaPct(current: number, previous: number | undefined): number | null {
  if (previous === undefined || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

interface UseVendorSalesSummaryParams {
  search?: string;
  status?: OrderStatus | '';
  channel?: OrderChannel | '';
  paymentMethod?: PosPaymentMethod | '';
  startDate?: string;
  endDate?: string;
  category?: string;
}

// Mirrors useVendorOrders' exact filter set so the summary tiles never
// disagree with what the Ventes table below them shows.
export function useVendorSalesSummary(params: UseVendorSalesSummaryParams = {}) {
  const { isAuthenticated } = useSession();
  const { data, isLoading } = useSWR(
    isAuthenticated
      ? [
          'orders-sales-summary', params.search, params.status, params.channel,
          params.paymentMethod, params.startDate, params.endDate, params.category,
        ]
      : null,
    () => {
      const qs = new URLSearchParams();
      if (params.search) qs.set('search', params.search);
      if (params.status) qs.set('status', params.status);
      if (params.channel) qs.set('channel', params.channel);
      if (params.paymentMethod) qs.set('payment_method', params.paymentMethod);
      if (params.startDate) qs.set('start_date', params.startDate);
      if (params.endDate) qs.set('end_date', params.endDate);
      if (params.category) qs.set('category', params.category);
      const query = qs.toString();
      return apiClient.get<SalesSummary>(`/orders/sales_summary/${query ? `?${query}` : ''}`);
    },
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  const empty: ChannelMetrics = { revenue: 0, count: 0 };
  return {
    total: data?.total ?? empty,
    online: data?.online ?? empty,
    pos: data?.pos ?? empty,
    previous: data?.previous ?? null,
    isLoading: isAuthenticated ? isLoading : false,
  };
}

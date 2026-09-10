'use client';

import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import type { DeliveryOrderMini } from '@/src/hooks/useDelivery';

export interface ClaimRefund {
  pkId: string; amount: string; reason: string; status: string; channel: string;
  wave_refund_id: string; error: string; created_at: string;
}
export interface ClaimSettlement {
  pkId: string; vendor_name: string; gross_amount: string; net_amount: string;
  status: string; wave_payout_id: string; error_code: string; error_message: string;
  paid_at: string | null;
}
export interface Claim {
  pkId: string;
  order: DeliveryOrderMini;
  opened_by_role: 'BUYER' | 'VENDOR' | 'STAFF';
  role_display: string;
  contact_phone: string;
  reason: string;
  reason_display: string;
  detail: string;
  status: string;
  status_display: string;
  resolution_note: string;
  resolved_at: string | null;
  refunds: ClaimRefund[];
  settlements: ClaimSettlement[];
  created_at: string;
}

const get = <T,>(url: string) => apiClient.get<T>(url);

export function useClaims(status: 'open' | 'all' = 'open') {
  const key = `/admin/claims/${status === 'open' ? '?status=open' : ''}`;
  const { data, error, isLoading, mutate } = useSWR<{ results?: Claim[] } | Claim[]>(key, get, {
    revalidateOnFocus: false,
  });
  const list = Array.isArray(data) ? data : (data?.results ?? []);
  return { claims: list, error, isLoading, refresh: () => mutate() };
}

export const resolveClaim = (
  claimId: string,
  body: { resolution: 'refund' | 'reject' | 'replace'; note?: string; reverse_settlement_ids?: string[] },
) => apiClient.post<Claim>(`/admin/claims/${claimId}/resolve/`, body);

export const reverseSettlement = (settlementId: string, reason: string) =>
  apiClient.post<{ pkId: string; status: string }>(
    `/admin/settlements/${settlementId}/reverse/`, { reason },
  );

// --- buyer / vendor self-service -----------------------------------------

export interface OrderClaimState {
  order_number: string;
  status: string;
  payment_status: string;
  can_cancel: boolean;
  cancel_blocked_reason: string;
  auto_refund: boolean;
  claims: Claim[];
}

export const getOrderClaimState = (orderNumber: string) =>
  apiClient.get<OrderClaimState>(`/orders/${orderNumber}/claim/`);

export const cancelOrder = (orderNumber: string, reason: string) =>
  apiClient.post<{ order_number: string; status: string; refunded: boolean }>(
    `/orders/${orderNumber}/cancel/`, { reason },
  );

export const openClaim = (
  orderNumber: string,
  body: { reason: string; detail?: string; contact_phone?: string },
) => apiClient.post<Claim>(`/orders/${orderNumber}/claim/`, body);

export const vendorRejectOrder = (orderNumber: string, reason: string) =>
  apiClient.post<{ order_number: string; status: string; mode: string }>(
    `/orders/${orderNumber}/vendor-reject/`, { reason },
  );

export const CLAIM_REASONS: { value: string; label: string }[] = [
  { value: 'NOT_RECEIVED', label: 'Commande non reçue' },
  { value: 'DAMAGED', label: 'Produit endommagé' },
  { value: 'WRONG_ITEM', label: 'Mauvais produit' },
  { value: 'NOT_AS_DESCRIBED', label: 'Non conforme à la description' },
  { value: 'CHANGED_MIND', label: "Changement d'avis" },
  { value: 'OTHER', label: 'Autre' },
];

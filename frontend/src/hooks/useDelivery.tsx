'use client';

import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import type { PayMode } from '@/src/lib/livreur/periods';

export type DeliveryStatus =
  | 'UNASSIGNED' | 'ASSIGNED' | 'PREPARING' | 'PICKED_UP' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'FAILED' | 'CANCELLED';

export interface DeliveryItem {
  name: string;
  variant: string;
  quantity: number;
  unit_price: string;
  line_total: string;
}

export type VehicleType = 'MOTO' | 'TRICYCLE' | 'CAR' | 'VAN' | 'BICYCLE' | 'ON_FOOT';

export const VEHICLE_TYPES: { value: VehicleType; label: string }[] = [
  { value: 'MOTO', label: 'Moto (2 roues)' },
  { value: 'TRICYCLE', label: 'Tricycle (3 roues)' },
  { value: 'CAR', label: 'Voiture' },
  { value: 'VAN', label: 'Camionnette' },
  { value: 'BICYCLE', label: 'Vélo' },
  { value: 'ON_FOOT', label: 'À pied' },
];

export interface Driver {
  pkId: string;
  vendor_id: string;
  vendor_name: string;
  name: string;
  full_name: string;
  phone: string;
  vehicle_type: VehicleType;
  vehicle_type_display: string;
  is_active: boolean;
  notes: string;
  active_deliveries: number;
  /** Le livreur peut se connecter à son espace (/livreur). */
  has_access: boolean;
  pay_mode: PayMode;
  pay_mode_display: string;
  /** Montant par jour, par mois ou par livraison selon pay_mode. */
  pay_rate: string;
  created_at: string;
}

export const PAY_MODES: { value: PayMode; label: string; rateLabel: string }[] = [
  { value: 'NONE', label: 'Non suivie', rateLabel: '' },
  { value: 'DAILY', label: 'Par jour', rateLabel: 'Montant par jour travaillé' },
  { value: 'MONTHLY', label: 'Par mois', rateLabel: 'Montant par mois' },
  { value: 'PER_DELIVERY', label: 'Par livraison', rateLabel: 'Montant par livraison' },
];

/** Relevé d'un livreur sur une période (montants en francs, chaînes). */
export interface DriverStatement {
  driver: { id: string; name: string; vendor_id: string; vendor_name: string; pay_mode: PayMode; pay_mode_display: string; pay_rate: string };
  start: string;
  end: string;
  delivered: number;
  failed: number;
  in_progress: number;
  fees: string;
  cash_collected: string;
  cash_remitted: string;
  cash_to_remit: string;
  cash_to_remit_total: string;
  worked_days: number;
  pay_due: string;
  pay_paid: string;
  pay_remaining: string;
  deliveries: { id: string; order_number: string; delivered_at: string; fee: string; cash: string; remitted: boolean }[];
}

export interface DeliveryAccounts {
  start: string;
  end: string;
  fees: string;
  drivers_cost: string;
  result: string;
  drivers: {
    id: string; name: string; is_active: boolean; pay_mode: PayMode; pay_mode_display: string;
    delivered: number; failed: number; fees: string; pay_due: string; pay_paid: string;
    pay_remaining: string; cash_to_remit_total: string;
  }[];
}

export interface DeliveryOrderMini {
  pkId: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  shipping_city: string;
  shipping_quartier: string;
  status: string;
  payment_status: string;
  payment_method: string;
  subtotal: string;
  shipping_cost: string;
  total: string;
  vendor_names: string[];
  item_count: number;
  created_at: string;
  paid_at: string | null;
}

export interface Delivery {
  pkId: string;
  order: DeliveryOrderMini;
  driver: Driver | null;
  vendor_id: string;
  vendor_name: string;
  status: DeliveryStatus;
  quartier: string;
  assigned_at: string | null;
  preparing_at: string | null;
  picked_up_at: string | null;
  out_at: string | null;
  delivered_at: string | null;
  failed_at: string | null;
  recipient_name: string;
  proof_photo: string | null;
  delivery_note: string;
  failure_reason: string;
  cod_amount: string;
  cod_collected: boolean;
  vendor_item_count: number;
  vendor_total: string;
  vendor_items: DeliveryItem[];
  created_at: string;
  updated_at: string;
}

export interface DriverStat {
  driver_id: string;
  name: string;
  vehicle_type: VehicleType;
  vehicle_type_display: string;
  vendor_name: string;
  is_active: boolean;
  active_load: number;
  delivered_today: number;
  delivered_7d: number;
  delivered_30d: number;
  failed_7d: number;
  success_rate: number | null;
  avg_hours_to_deliver: number | null;
  cod_collected_7d: string;
}

export interface QuartierDefault {
  pkId: string;
  quartier: string;
  driver: string;
  driver_name: string;
  driver_vehicle: string;
  created_at: string;
}

const get = <T,>(url: string) => apiClient.get<T>(url);

function listParams(params: Record<string, string | undefined>) {
  const q = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v).map(([k, v]) => [k, String(v)]),
  ).toString();
  return q ? `?${q}` : '';
}
function unwrap<T>(data: { results?: T[] } | T[] | undefined): T[] {
  return Array.isArray(data) ? data : (data?.results ?? []);
}

export function useDeliveries(params: { status?: string; driver?: string; quartier?: string; vendor?: string; search?: string } = {}) {
  const key = `/delivery/deliveries/${listParams(params)}`;
  const { data, error, isLoading, mutate } = useSWR<{ results?: Delivery[] } | Delivery[]>(key, get, {
    revalidateOnFocus: true,
    refreshInterval: 30000,
  });
  return { deliveries: unwrap<Delivery>(data), error, isLoading, refresh: () => mutate() };
}

export function useDrivers(params: { activeOnly?: boolean; vendor?: string } = {}) {
  const key = `/delivery/drivers/${listParams({ active: params.activeOnly ? '1' : undefined, vendor: params.vendor })}`;
  const { data, error, isLoading, mutate } = useSWR<{ results?: Driver[] } | Driver[]>(key, get, { revalidateOnFocus: false });
  return { drivers: unwrap<Driver>(data), error, isLoading, refresh: () => mutate() };
}

export function useDriverStats(vendor?: string) {
  const key = `/delivery/driver-stats/${listParams({ vendor })}`;
  const { data, error, isLoading, mutate } = useSWR<{ drivers: DriverStat[] }>(key, get, { revalidateOnFocus: false });
  return { stats: data?.drivers ?? [], error, isLoading, refresh: () => mutate() };
}

export function useQuartierDefaults(vendor?: string) {
  const key = `/delivery/quartier-defaults/${listParams({ vendor })}`;
  const { data, error, isLoading, mutate } = useSWR<{ results?: QuartierDefault[] } | QuartierDefault[]>(key, get, { revalidateOnFocus: false });
  return { defaults: unwrap<QuartierDefault>(data), error, isLoading, refresh: () => mutate() };
}

export function useDriverStatement(pkId: string | undefined, start: string, end: string) {
  const key = pkId ? `/delivery/drivers/${pkId}/releve/${listParams({ start, end })}` : null;
  const { data, error, isLoading, mutate } = useSWR<DriverStatement>(key, get, { revalidateOnFocus: false });
  return { statement: data, error, isLoading, refresh: () => mutate() };
}

export function useDeliveryAccounts(vendor: string, start: string, end: string) {
  const key = `/delivery/comptes/${listParams({ vendor, start, end })}`;
  const { data, error, isLoading } = useSWR<DeliveryAccounts>(key, get, { revalidateOnFocus: false });
  return { accounts: data, error, isLoading };
}

/** Relevés du livreur connecté (un par boutique). */
export function useMyStatements(start: string, end: string) {
  const key = `/livreur/releve/${listParams({ start, end })}`;
  const { data, error, isLoading } = useSWR<DriverStatement[]>(key, get, { revalidateOnFocus: false });
  return { statements: data ?? [], error, isLoading };
}

export const payDriver = (pkId: string, body: {
  amount: number; date: string; payment_method?: string; start: string; end: string;
}) => apiClient.post<{ id: string; label: string }>(`/delivery/drivers/${pkId}/payer/`, body);

/** La boutique note (true) ou annule (false) l'argent remis par le livreur. */
export const remitCash = (deliveryIds: string[], remitted: boolean) =>
  apiClient.post<{ updated: number }>('/delivery/deliveries/remit/', { delivery_ids: deliveryIds, remitted });

export const createDriver = (body: {
  vendor_id: string; name: string; phone: string; full_name?: string; vehicle_type?: VehicleType; notes?: string;
}) => apiClient.post<Driver>('/delivery/drivers/', body);

export const updateDriver = (pkId: string, body: Partial<Driver>) =>
  apiClient.patch<Driver>(`/delivery/drivers/${pkId}/`, body);

export const deleteDriver = (pkId: string) => apiClient.delete(`/delivery/drivers/${pkId}/`);

export interface DriverAccessResult {
  has_access: boolean;
  temporary_password?: string;
  whatsapp_sent?: boolean;
}

/** Donner (true) ou retirer (false) l'accès du livreur à son espace. */
export const setDriverAccess = (pkId: string, give: boolean) =>
  give
    ? apiClient.post<DriverAccessResult>(`/delivery/drivers/${pkId}/access/`, {})
    : apiClient.delete<DriverAccessResult>(`/delivery/drivers/${pkId}/access/`);

export const setQuartierDefault = (quartier: string, driver: string) =>
  apiClient.post<QuartierDefault>('/delivery/quartier-defaults/', { quartier, driver });

export const removeQuartierDefault = (pkId: string) =>
  apiClient.delete(`/delivery/quartier-defaults/${pkId}/`);

export const assignDelivery = (deliveryId: string, driverId: string) =>
  apiClient.post<Delivery>(`/delivery/deliveries/${deliveryId}/assign/`, { driver_id: driverId });

export const setDeliveryCod = (deliveryId: string, amount: number | string) =>
  apiClient.post<Delivery>(`/delivery/deliveries/${deliveryId}/cod/`, { cod_amount: amount });

export const bulkAssignDeliveries = (deliveryIds: string[], driverId: string) =>
  apiClient.post<{ assigned: number }>('/delivery/deliveries/bulk-assign/', {
    delivery_ids: deliveryIds, driver_id: driverId,
  });

export function setDeliveryStatus(
  deliveryId: string,
  status: DeliveryStatus,
  extra: { recipient_name?: string; delivery_note?: string; failure_reason?: string;
           cod_collected?: boolean; proof_photo?: File | null } = {},
) {
  const fd = new FormData();
  fd.append('status', status);
  if (extra.recipient_name) fd.append('recipient_name', extra.recipient_name);
  if (extra.delivery_note) fd.append('delivery_note', extra.delivery_note);
  if (extra.failure_reason) fd.append('failure_reason', extra.failure_reason);
  if (extra.cod_collected != null) fd.append('cod_collected', extra.cod_collected ? 'true' : 'false');
  if (extra.proof_photo) fd.append('proof_photo', extra.proof_photo);
  return apiClient.post<Delivery>(`/delivery/deliveries/${deliveryId}/status/`, fd);
}

export const STATUS_LABEL: Record<DeliveryStatus, string> = {
  UNASSIGNED: 'À assigner', ASSIGNED: 'Assignée', PREPARING: 'En préparation',
  PICKED_UP: 'Récupéré', OUT_FOR_DELIVERY: 'En livraison', DELIVERED: 'Livrée', FAILED: 'Échec',
  CANCELLED: 'Annulée',
};
export const STATUS_STYLE: Record<DeliveryStatus, string> = {
  UNASSIGNED: 'bg-[var(--surface-alt,#f0f0f0)] text-body',
  ASSIGNED: 'bg-blue-50 text-blue-700',
  PREPARING: 'bg-orange-50 text-orange-700',
  PICKED_UP: 'bg-amber-50 text-amber-700',
  OUT_FOR_DELIVERY: 'bg-violet-50 text-violet-700',
  DELIVERED: 'bg-[#1baf7a]/10 text-[#1baf7a]',
  FAILED: 'bg-discount/10 text-discount',
  CANCELLED: 'bg-[var(--surface-alt,#f0f0f0)] text-body opacity-70',
};

export function nextDeliveryStatus(current: DeliveryStatus): DeliveryStatus | null {
  const order: DeliveryStatus[] = ['ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  if (current === 'CANCELLED') return null;
  if (current === 'UNASSIGNED') return 'ASSIGNED';
  if (current === 'PREPARING') return 'PICKED_UP';
  if (current === 'FAILED') return 'OUT_FOR_DELIVERY';
  const i = order.indexOf(current);
  return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
}

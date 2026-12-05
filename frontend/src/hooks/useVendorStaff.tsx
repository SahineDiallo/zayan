import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export type VendorStaffRole = 'OWNER' | 'STAFF';

export interface VendorStaffMember {
  id: string;
  user_id: number;
  first_name: string;
  last_name: string;
  phone: string;
  role: VendorStaffRole;
  created_at: string;
  can_manage_products: boolean;
  can_manage_orders: boolean;
  can_manage_settings: boolean;
  can_manage_storefront: boolean;
  can_use_pos: boolean;
  can_manage_expenses: boolean;
  monthly_salary: string | null;
  /** Rempli quand l'offre ne compte plus assez de places : la ligne reste, sans accès. */
  suspended_at: string | null;
}

interface PaginatedStaff {
  count: number;
  results: VendorStaffMember[];
}

async function fetchStaff(): Promise<VendorStaffMember[]> {
  const data = await apiClient.get<PaginatedStaff | VendorStaffMember[]>('/vendors/staff/');
  return Array.isArray(data) ? data : data.results;
}

export function useVendorStaff() {
  const { data, error, isLoading, mutate } = useSWR('vendor-staff', fetchStaff, {
    revalidateOnFocus: false,
  });

  return {
    staff: data ?? [],
    isLoading,
    error,
    refresh: () => mutate(),
  };
}

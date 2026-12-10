import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export type ExpenseCategory = 'RENT' | 'ELECTRICITY' | 'WATER' | 'SUPPLIES' | 'SALARY' | 'TRANSPORT' | 'DRIVERS' | 'OTHER';
export type ExpenseRecurrence = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
export type ExpensePaymentMethod = 'WAVE' | 'ORANGE_MONEY' | 'CASH' | 'TRANSFER';

export const EXPENSE_PAYMENT_METHOD_LABELS: Record<ExpensePaymentMethod, string> = {
  WAVE: 'Wave',
  ORANGE_MONEY: 'Orange Money',
  CASH: 'Espèces',
  TRANSFER: 'Virement',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  RENT: 'Loyer',
  ELECTRICITY: 'Électricité',
  WATER: 'Eau',
  SUPPLIES: 'Fournitures',
  SALARY: 'Salaire',
  TRANSPORT: 'Transport',
  DRIVERS: 'Livreurs',
  OTHER: 'Autre',
};

export const EXPENSE_RECURRENCE_LABELS: Record<ExpenseRecurrence, string> = {
  NONE: 'Ponctuelle',
  DAILY: 'Quotidienne',
  WEEKLY: 'Hebdomadaire',
  MONTHLY: 'Mensuelle',
};

export interface VendorExpense {
  pkId: string;
  vendor: string;
  category: ExpenseCategory;
  label: string;
  amount: string;
  date: string;
  notes: string;
  payment_method: ExpensePaymentMethod | '';
  staff_member: string | null;
  staff_member_name: string | null;
  recurrence: ExpenseRecurrence;
  next_due_date: string | null;
  is_active: boolean;
  generated_from: string | null;
  created_at: string;
}

export interface ExpenseSummary {
  month_total: string;
  by_category: { category: ExpenseCategory; total: string }[];
  fixed_total: string;
  variable_total: string;
  recurring_count: number;
  gross_revenue: string;
  net_margin_amount: string;
  net_margin_pct: number | null;
}

export interface SalaryRow {
  staff_id: string;
  name: string;
  monthly_salary: string;
  paid_this_month: boolean;
  paid_expense_id: string | null;
  paid_date: string | null;
  paid_amount: string | null;
}

export interface SalarySummary {
  rows: SalaryRow[];
  expected_total: string;
  paid_total: string;
  due_total: string;
}

interface PaginatedExpenses {
  count: number;
  results: VendorExpense[];
}

async function fetchExpenses(vendorId: string): Promise<VendorExpense[]> {
  const data = await apiClient.get<PaginatedExpenses | VendorExpense[]>(`/expenses/?vendor=${vendorId}`);
  return Array.isArray(data) ? data : data.results;
}

async function fetchSummary(vendorId: string): Promise<ExpenseSummary> {
  return apiClient.get<ExpenseSummary>(`/expenses/summary/?vendor=${vendorId}`);
}

async function fetchSalaries(vendorId: string): Promise<SalarySummary> {
  return apiClient.get<SalarySummary>(`/expenses/salaries/?vendor=${vendorId}`);
}

export function useVendorExpenses(vendorId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR(
    vendorId ? ['vendor-expenses', vendorId] : null,
    () => fetchExpenses(vendorId as string),
    { revalidateOnFocus: false }
  );

  return {
    expenses: data ?? [],
    isLoading,
    error,
    refresh: () => mutate(),
  };
}

export function useExpenseSummary(vendorId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR(
    vendorId ? ['expense-summary', vendorId] : null,
    () => fetchSummary(vendorId as string),
    { revalidateOnFocus: false }
  );

  return {
    summary: data ?? null,
    isLoading,
    error,
    refresh: () => mutate(),
  };
}

export function useSalarySummary(vendorId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR(
    vendorId ? ['salary-summary', vendorId] : null,
    () => fetchSalaries(vendorId as string),
    { revalidateOnFocus: false }
  );

  return {
    salaries: data ?? null,
    isLoading,
    error,
    refresh: () => mutate(),
  };
}

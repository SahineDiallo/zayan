import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export type DocumentType = 'INVOICE' | 'PROFORMA' | 'CREDIT_NOTE';
export type DocumentStatus = 'DRAFT' | 'SENT' | 'PAID' | 'OVERDUE' | 'CANCELLED' | 'ACCEPTED' | 'CONVERTED';

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  INVOICE: 'Facture',
  PROFORMA: 'Devis proforma',
  CREDIT_NOTE: 'Avoir',
};

export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, string> = {
  DRAFT: 'Brouillon',
  SENT: 'Envoyée',
  PAID: 'Payée',
  OVERDUE: 'En retard',
  CANCELLED: 'Annulée',
  ACCEPTED: 'Acceptée',
  CONVERTED: 'Convertie',
};

export type DiscountType = 'NONE' | 'PERCENT' | 'AMOUNT';

export interface InvoiceItem {
  id: string;
  product: string | null;
  variant: string | null;
  description: string;
  quantity: string;
  unit_price: string;
  discount_type: DiscountType;
  discount_value: string;
  line_total: string;
}

export interface InvoiceDocument {
  id: string;
  vendor: string;
  document_type: DocumentType;
  number: string;
  status: DocumentStatus;
  client_name: string;
  client_phone: string;
  client_email: string;
  client_address: string;
  issue_date: string;
  due_date: string | null;
  validity_days: number | null;
  tva_rate: string;
  subtotal_ht: string;
  tva_amount: string;
  total_ttc: string;
  notes: string;
  converted_from: string | null;
  credits_document: string | null;
  paid_at: string | null;
  pdf_url: string | null;
  items: InvoiceItem[];
  created_at: string;
}

export interface InvoiceSummary {
  month_invoiced_total: number;
  pending_proforma_count: number;
  pending_proforma_value: number;
  overdue_count: number;
  overdue_value: number;
  has_legal_identity: boolean;
}

export interface InvoiceItemInput {
  product?: string;
  variant?: string;
  description: string;
  quantity: string;
  unit_price: string;
  discount_type?: DiscountType;
  discount_value?: string;
}

export interface InvoiceClient {
  id: string;
  vendor: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  created_at: string;
}

export interface InvoiceClientInput {
  vendor: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}

export interface InvoiceDocumentInput {
  vendor: string;
  document_type: DocumentType;
  client?: string;
  client_name: string;
  client_phone?: string;
  client_email?: string;
  client_address?: string;
  issue_date: string;
  due_date?: string;
  validity_days?: number;
  tva_rate?: string;
  notes?: string;
  items: InvoiceItemInput[];
}

interface PaginatedDocuments {
  count: number;
  results: InvoiceDocument[];
}

async function fetchDocuments(vendorId: string, filters: { type?: string; status?: string; search?: string }): Promise<InvoiceDocument[]> {
  const qs = new URLSearchParams({ vendor: vendorId });
  if (filters.type) qs.set('type', filters.type);
  if (filters.status) qs.set('status', filters.status);
  if (filters.search) qs.set('search', filters.search);
  const data = await apiClient.get<PaginatedDocuments | InvoiceDocument[]>(`/invoicing/documents/?${qs.toString()}`);
  return Array.isArray(data) ? data : data.results;
}

async function fetchSummary(vendorId: string): Promise<InvoiceSummary> {
  return apiClient.get<InvoiceSummary>(`/invoicing/documents/summary/?vendor=${vendorId}`);
}

interface PaginatedClients {
  count: number;
  results: InvoiceClient[];
}

async function fetchClients(vendorId: string, search?: string): Promise<InvoiceClient[]> {
  const qs = new URLSearchParams({ vendor: vendorId });
  if (search) qs.set('search', search);
  const data = await apiClient.get<PaginatedClients | InvoiceClient[]>(`/invoicing/clients/?${qs.toString()}`);
  return Array.isArray(data) ? data : data.results;
}

export function useInvoiceClients(vendorId: string | undefined, search?: string) {
  const { data, error, isLoading, mutate } = useSWR(
    vendorId ? ['invoice-clients', vendorId, search] : null,
    () => fetchClients(vendorId as string, search),
    { revalidateOnFocus: false }
  );

  return {
    clients: data ?? [],
    isLoading,
    error,
    refresh: () => mutate(),
  };
}

export async function createClient(input: InvoiceClientInput): Promise<InvoiceClient> {
  return apiClient.post<InvoiceClient>('/invoicing/clients/', input);
}

export async function updateClient(id: string, input: Partial<InvoiceClientInput>): Promise<InvoiceClient> {
  return apiClient.patch<InvoiceClient>(`/invoicing/clients/${id}/`, input);
}

export async function deleteClient(id: string): Promise<void> {
  return apiClient.delete(`/invoicing/clients/${id}/`);
}

export async function backfillClientsFromOrders(vendorId: string): Promise<{ created: number }> {
  return apiClient.post<{ created: number }>('/invoicing/clients/backfill_from_orders/', { vendor: vendorId });
}

export interface ClientOrderSummary {
  order_number: string;
  created_at: string;
  status: string;
  payment_method: string;
  total: string | number;
  item_count: number;
}

export interface ClientHistory {
  orders: ClientOrderSummary[];
  orders_total_spent: number;
  documents: InvoiceDocument[];
}

export function useClientHistory(clientId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR(
    clientId ? ['client-history', clientId] : null,
    () => apiClient.get<ClientHistory>(`/invoicing/clients/${clientId}/orders/`),
    { revalidateOnFocus: false }
  );

  return {
    history: data ?? null,
    isLoading,
    error,
    refresh: () => mutate(),
  };
}

/* ---------- Client spreadsheet import (Odoo-style field mapping) ---------- */

export interface ImportFieldChoice {
  key: string;
  label: string;
}

export interface ImportPreview {
  vendor: string;
  headers: string[];
  mapping: Record<string, string | null>;
  field_choices: ImportFieldChoice[];
  preview_rows: string[][];
  total_rows: number;
}

export async function previewClientImport(vendorId: string, file: File): Promise<ImportPreview> {
  const formData = new FormData();
  formData.append('vendor', vendorId);
  formData.append('file', file);
  return apiClient.post<ImportPreview>('/invoicing/clients/import_preview/', formData);
}

export interface ImportSummary {
  created: number;
  skipped_duplicate: { row: number; name: string; phone: string }[];
  skipped_duplicate_count: number;
  skipped_no_name: number;
}

export async function importClients(
  vendorId: string, file: File, mapping: Record<string, string | null>
): Promise<ImportSummary> {
  const formData = new FormData();
  formData.append('vendor', vendorId);
  formData.append('file', file);
  formData.append('mapping', JSON.stringify(mapping));
  return apiClient.post<ImportSummary>('/invoicing/clients/import_file/', formData);
}

export function useInvoiceDocuments(vendorId: string | undefined, filters: { type?: string; status?: string; search?: string } = {}) {
  const { data, error, isLoading, mutate } = useSWR(
    vendorId ? ['invoice-documents', vendorId, filters.type, filters.status, filters.search] : null,
    () => fetchDocuments(vendorId as string, filters),
    { revalidateOnFocus: false }
  );

  return {
    documents: data ?? [],
    isLoading,
    error,
    refresh: () => mutate(),
  };
}

export function useInvoiceSummary(vendorId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR(
    vendorId ? ['invoice-summary', vendorId] : null,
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

export async function createInvoiceDocument(input: InvoiceDocumentInput): Promise<InvoiceDocument> {
  const doc = await apiClient.post<InvoiceDocument>('/invoicing/documents/', input);
  return apiClient.post<InvoiceDocument>(`/invoicing/documents/${doc.id}/generate_pdf/`);
}

export async function markDocumentSent(id: string): Promise<InvoiceDocument> {
  return apiClient.post<InvoiceDocument>(`/invoicing/documents/${id}/mark_sent/`);
}

export async function markDocumentPaid(id: string): Promise<InvoiceDocument> {
  return apiClient.post<InvoiceDocument>(`/invoicing/documents/${id}/mark_paid/`);
}

export async function convertProformaToInvoice(id: string): Promise<InvoiceDocument> {
  return apiClient.post<InvoiceDocument>(`/invoicing/documents/${id}/convert_to_invoice/`);
}

export async function deleteInvoiceDocument(id: string): Promise<void> {
  return apiClient.delete(`/invoicing/documents/${id}/`);
}

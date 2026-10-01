import { apiClient } from '@/src/lib/apiClient';

export interface MarketingImage {
  id: string;
  image_url: string;
  created_at: string;
}

export async function uploadMarketingImage(vendorId: string, file: File): Promise<MarketingImage> {
  const formData = new FormData();
  formData.append('vendor', vendorId);
  formData.append('image', file);
  return apiClient.post<MarketingImage>('/marketing-images/', formData);
}

export async function deleteMarketingImage(id: string): Promise<void> {
  return apiClient.delete(`/marketing-images/${id}/`);
}

export interface SendMarketingMessageInput {
  customer_phones: string[];
  message: string;
  product?: string;
  image_ids?: string[];
}

export interface SendMarketingMessageResult {
  sent: string[];
  failed: string[];
}

export async function sendMarketingMessage(input: SendMarketingMessageInput): Promise<SendMarketingMessageResult> {
  return apiClient.post<SendMarketingMessageResult>('/orders/send_marketing_message/', input);
}

// src/hooks/useShippingEstimate.ts
'use client';

import { useEffect, useRef, useState } from 'react';
import { apiClient } from '@/src/lib/apiClient';

interface EstimateItem {
  product_id: string;
  variant_id: string | null;
  quantity: number;
}

export interface ShippingEstimate {
  fee: number;
  toBeDiscussed: boolean;
  loading: boolean;
}

/**
 * The real delivery fee for the current cart — each vendor's own config
 * (or "à discuter avec le livreur" if none/several vendors), computed the
 * same way the backend prices the order at checkout (see
 * catalog.services.shipping). Debounced so picking a quartier doesn't fire
 * a request per interaction. Never authoritative on its own: the order
 * itself recomputes this server-side regardless of what this shows.
 */
export function useShippingEstimate(items: EstimateItem[], quartier: string): ShippingEstimate {
  const key = JSON.stringify(items.map((i) => [i.product_id, i.variant_id, i.quantity]));
  const [estimate, setEstimate] = useState<ShippingEstimate>({
    fee: 0,
    toBeDiscussed: false,
    loading: items.length > 0,
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (items.length === 0) {
      setEstimate({ fee: 0, toBeDiscussed: false, loading: false });
      return;
    }
    setEstimate((prev) => ({ ...prev, loading: true }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const res = await apiClient.post<{ fee: string; to_be_discussed: boolean }>(
          '/products-check/shipping-estimate/',
          { items, quartier },
        );
        setEstimate({ fee: parseFloat(res.fee), toBeDiscussed: res.to_be_discussed, loading: false });
      } catch {
        // The order-creation response stays authoritative either way — a
        // failed preview just falls back to the honest "we don't know yet".
        setEstimate({ fee: 0, toBeDiscussed: true, loading: false });
      }
    }, 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, quartier]);

  return estimate;
}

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
  /** Prix des produits recalculé par le serveur (null tant qu'inconnu). */
  subtotal: number | null;
  /** Frais de paiement Wave et montant total que Wave demandera. */
  waveFee: number | null;
  waveTotal: number | null;
  /** Zones choisies par la boutique, avec leur prix (null : pas de
   * restriction, toutes les zones sont proposées). */
  zones: { name: string; fee: number | null }[] | null;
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
    subtotal: null,
    waveFee: null,
    waveTotal: null,
    zones: null,
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (items.length === 0) {
      setEstimate({ fee: 0, toBeDiscussed: false, loading: false, subtotal: null, waveFee: null, waveTotal: null, zones: null });
      return;
    }
    setEstimate((prev) => ({ ...prev, loading: true }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const res = await apiClient.post<{
          fee: string; to_be_discussed: boolean; subtotal: string; wave_fee?: string; wave_total?: string;
          zones?: { name: string; fee: string | null }[] | null;
        }>('/products-check/shipping-estimate/', { items, quartier });
        const num = (v?: string) => (v === undefined || v === null ? null : parseFloat(v));
        setEstimate({
          fee: parseFloat(res.fee),
          toBeDiscussed: res.to_be_discussed,
          loading: false,
          subtotal: num(res.subtotal),
          waveFee: num(res.wave_fee),
          waveTotal: num(res.wave_total),
          zones: res.zones ? res.zones.map((z) => ({ name: z.name, fee: z.fee === null ? null : parseFloat(z.fee) })) : null,
        });
      } catch {
        // The order-creation response stays authoritative either way — a
        // failed preview just falls back to the honest "we don't know yet".
        setEstimate((prev) => ({ ...prev, fee: 0, toBeDiscussed: true, loading: false, subtotal: null, waveFee: null, waveTotal: null }));
      }
    }, 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, quartier]);

  return estimate;
}

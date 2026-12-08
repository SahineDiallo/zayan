'use client';

import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export type VendorNotificationKind = 'ORDER_NEW' | 'ORDER_CANCELLED' | 'CLAIM_OPENED' | 'LOW_STOCK';

export interface VendorNotificationItem {
  id: number;
  kind: VendorNotificationKind;
  title: string;
  body: string;
  /** Chemin de l'espace (/vendeur/...), à passer par vendorHref. */
  url: string;
  created_at: string;
  unread: boolean;
}

interface NotificationsPage {
  unread: number;
  items: VendorNotificationItem[];
}

// Même rythme que l'ancienne alerte des commandes ; une notification push
// reçue par l'appareil déclenche aussi une mise à jour immédiate (refresh).
const POLL_INTERVAL_MS = 45_000;

/** Notifications d'une boutique (cloche de l'espace). */
export function useVendorNotifications(vendorId: string | undefined) {
  const { data, mutate } = useSWR(
    vendorId ? ['vendor-notifications', vendorId] : null,
    () => apiClient.get<NotificationsPage>(`/vendors/notifications/?vendor=${encodeURIComponent(vendorId!)}`),
    { refreshInterval: POLL_INTERVAL_MS, shouldRetryOnError: false },
  );

  /**
   * Tout ce qui est affiché est vu : le nombre tombe à 0 ; les lignes gardent
   * leur marque jusqu'au prochain passage. Vu jusqu'à la dernière notification
   * affichée (`last`) : une notification arrivée entre-temps reste non lue.
   */
  const markSeen = async () => {
    if (!vendorId || !data?.unread) return;
    try {
      await mutate(
        async (current) => {
          const result = await apiClient.post<{ unread: number }>('/vendors/notifications/seen/', {
            vendor: vendorId,
            last: data.items[0]?.id ?? null,
          });
          return current && { ...current, unread: result.unread };
        },
        { optimisticData: { ...data, unread: 0 }, revalidate: false },
      );
    } catch {
      // Hors ligne : le nombre revient, il sera remis à zéro à la prochaine ouverture.
    }
  };

  return {
    items: data?.items ?? [],
    unread: data?.unread ?? 0,
    loaded: data !== undefined,
    markSeen,
    /** Relecture immédiate (fonction stable : SWR garde la même). */
    refresh: mutate,
  };
}

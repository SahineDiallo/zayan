'use client';

import { useEffect } from 'react';
import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import type { ToProcess } from '@/src/lib/nav/countBadge';

/** Nombres « à traiter » des rubriques, relus à chaque changement de page,
 * au retour sur l'onglet et toutes les 60 secondes. */
export function useToProcess(vendorId: string | undefined, pathname: string): ToProcess {
  const key = vendorId ? `/vendors/a-traiter/?vendor=${vendorId}` : null;
  const { data, mutate } = useSWR<ToProcess>(key, (url: string) => apiClient.get<ToProcess>(url), {
    refreshInterval: 60000,
    revalidateOnFocus: true,
  });
  useEffect(() => {
    if (key) mutate();
  }, [key, pathname, mutate]);
  return data ?? {};
}

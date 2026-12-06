// Carte des premiers pas (spec D2 §4) : l'état vient du serveur, relu à chaque
// retour sur le tableau de bord, pas au retour sur l'onglet (« Votre boutique
// est prête » reste affiché jusqu'à la prochaine visite).
'use client';

import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export type OnboardingStepKey = 'logo' | 'product' | 'delivery' | 'site' | 'share';

export type OnboardingState = {
  visible: boolean;
  collapsed: boolean;
  just_completed: boolean;
  steps: { key: OnboardingStepKey; done: boolean }[];
  done: number;
  total: number;
};

export function useOnboarding(vendorId: string | null | undefined) {
  const { data, mutate } = useSWR<OnboardingState>(
    vendorId ? ['onboarding', vendorId] : null,
    () => apiClient.get<OnboardingState>(`/vendors/onboarding/?vendor=${vendorId}`),
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );

  const collapse = async (collapsed: boolean) => {
    if (!data) return;
    await mutate(
      async () => {
        await apiClient.patch('/vendors/onboarding/', { vendor: vendorId, collapsed });
        return { ...data, collapsed };
      },
      { optimisticData: { ...data, collapsed }, rollbackOnError: true, revalidate: false },
    );
  };

  // La réponse est l'état à jour : c'est elle qui peut porter just_completed,
  // une relecture après coup ne le verrait plus.
  const markShared = async () => {
    await mutate(apiClient.post<OnboardingState>('/vendors/onboarding/shared/', { vendor: vendorId }), { revalidate: false });
  };

  return { state: data ?? null, collapse, markShared };
}

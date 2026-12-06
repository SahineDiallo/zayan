// Moyens de connexion proposés par le serveur (spec D2 §2.2) : Google si sa clé
// est réglée, e-mail si l'envoi d'e-mails l'est.
import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

type AuthMethods = { google: boolean; email: boolean };

export function useAuthMethods(): AuthMethods & { isLoading: boolean } {
  const { data, error, isLoading } = useSWR<AuthMethods>('auth-methods', () => apiClient.get<AuthMethods>('/accounts/methods/'), {
    revalidateOnFocus: false,
  });
  // Serveur injoignable : Google, le moyen proposé depuis toujours, reste affiché.
  return { google: data?.google ?? Boolean(error), email: data?.email ?? false, isLoading };
}

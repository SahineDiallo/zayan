// src/hooks/useSession.tsx
import useSWR from 'swr';
import { apiClient, ApiError } from '@/src/lib/apiClient';

export type UserRole = 'CUSTOMER' | 'VENDOR' | 'ADMIN';

export interface SessionUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  role: UserRole;
  is_staff: boolean;
}

async function fetchMe(): Promise<SessionUser | null> {
  try {
    return await apiClient.get<SessionUser>('/accounts/me/');
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      return null;
    }
    throw err;
  }
}

export interface ClosedVendorInfo {
  id: string;
  name: string;
  slug: string;
  closed_at: string;
  has_whatsapp: boolean;
}

interface GoogleAuthResult {
  user: SessionUser;
  needsOnboarding: boolean;
  closedVendor: ClosedVendorInfo | null;
}

interface UseSessionReturn {
  user: SessionUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: Error | undefined;
  login: (username: string, password: string) => Promise<SessionUser>;
  loginWithGoogle: (credential: string) => Promise<GoogleAuthResult>;
  logout: () => Promise<void>;
  refresh: () => Promise<SessionUser | null | undefined>;
}

export async function requestVendorReactivation(slug: string, whatsappNumber: string): Promise<void> {
  await apiClient.post(`/vendors/${slug}/request_reactivation/`, { whatsapp_number: whatsappNumber });
}

export async function confirmVendorReactivation(slug: string, code: string): Promise<void> {
  await apiClient.post(`/vendors/${slug}/confirm_reactivation/`, { code });
}

export function useSession(): UseSessionReturn {
  const { data, error, isLoading, mutate } = useSWR<SessionUser | null>('session-me', fetchMe, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });

  const login = async (username: string, password: string) => {
    const user = await apiClient.post<SessionUser>('/accounts/login/', { username, password });
    await mutate(user, false);
    return user;
  };

  const loginWithGoogle = async (credential: string): Promise<GoogleAuthResult> => {
    const data = await apiClient.post<SessionUser & { needs_onboarding: boolean; closed_vendor?: ClosedVendorInfo }>(
      '/accounts/google/',
      { credential },
    );
    const { needs_onboarding, closed_vendor, ...user } = data;
    await mutate(user, false);
    return { user, needsOnboarding: needs_onboarding, closedVendor: closed_vendor ?? null };
  };

  const logout = async () => {
    await apiClient.post('/accounts/logout/');
    await mutate(null, false);
  };

  return {
    user: data ?? null,
    isLoading,
    isAuthenticated: Boolean(data),
    error,
    login,
    loginWithGoogle,
    logout,
    refresh: () => mutate(),
  };
}

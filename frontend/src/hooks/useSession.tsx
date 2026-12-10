// src/hooks/useSession.tsx
import useSWR from 'swr';
import { apiClient, ApiError } from '@/src/lib/apiClient';

export type UserRole = 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'DRIVER';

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

export interface GoogleAuthResult {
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
  /** Inscription par e-mail : envoie un code, n'ouvre pas encore la session. */
  signupWithEmail: (firstName: string, email: string, password: string) => Promise<void>;
  verifyEmail: (email: string, code: string) => Promise<GoogleAuthResult>;
  loginWithEmail: (email: string, password: string) => Promise<GoogleAuthResult>;
  requestPasswordReset: (email: string) => Promise<void>;
  confirmPasswordReset: (email: string, code: string, password: string) => Promise<GoogleAuthResult>;
  resendCode: (email: string, purpose: 'verify' | 'reset') => Promise<void>;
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

  // Toute ouverture de session (Google, code e-mail, mot de passe) renvoie la
  // même réponse : l'utilisateur, needs_onboarding et une boutique fermée éventuelle.
  const signIn = async (path: string, body: Record<string, string>): Promise<GoogleAuthResult> => {
    const data = await apiClient.post<SessionUser & { needs_onboarding: boolean; closed_vendor?: ClosedVendorInfo }>(
      path,
      body,
    );
    const { needs_onboarding, closed_vendor, ...user } = data;
    // The backend DOES create a real session here even when closed_vendor is
    // set (so the reactivation endpoints, which require auth, can be called
    // right after) — but updating the session cache immediately would flip
    // isAuthenticated to true before the caller gets to read closedVendor
    // from this return value, and any effect watching isAuthenticated (e.g.
    // the login page's own redirect-once-logged-in effect) would navigate
    // away before the reactivation screen ever renders. Deferring the cache
    // update until the caller has handled closed_vendor avoids that race.
    if (!closed_vendor) {
      await mutate(user, false);
    }
    return { user, needsOnboarding: needs_onboarding, closedVendor: closed_vendor ?? null };
  };

  const loginWithGoogle = (credential: string) => signIn('/accounts/google/', { credential });
  const signupWithEmail = async (firstName: string, email: string, password: string) => {
    await apiClient.post('/accounts/signup/', { first_name: firstName, email, password });
  };
  const verifyEmail = (email: string, code: string) => signIn('/accounts/verify-email/', { email, code });
  const loginWithEmail = (email: string, password: string) => signIn('/accounts/login/', { email, password });
  const requestPasswordReset = async (email: string) => {
    await apiClient.post('/accounts/password-reset/', { email });
  };
  const confirmPasswordReset = (email: string, code: string, password: string) =>
    signIn('/accounts/password-reset/confirm/', { email, code, password });
  const resendCode = async (email: string, purpose: 'verify' | 'reset') => {
    await apiClient.post('/accounts/resend-code/', { email, purpose });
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
    signupWithEmail,
    verifyEmail,
    loginWithEmail,
    requestPasswordReset,
    confirmPasswordReset,
    resendCode,
    logout,
    refresh: () => mutate(),
  };
}

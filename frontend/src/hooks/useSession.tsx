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

interface UseSessionReturn {
  user: SessionUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: Error | undefined;
  login: (username: string, password: string) => Promise<SessionUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<SessionUser | null | undefined>;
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
    logout,
    refresh: () => mutate(),
  };
}

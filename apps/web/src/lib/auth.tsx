'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { AuthResponse, CompleteProfileInput, LoginInput, RegisterInput, UserDto } from '@noteloop/shared';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, onAuthChange, restoreSession, setAccessToken } from './api';

interface AuthState {
  user: UserDto | null;
  loading: boolean;
  login: (input: LoginInput) => Promise<UserDto>;
  register: (input: RegisterInput) => Promise<UserDto>;
  google: (idToken: string) => Promise<{ user: UserDto; isNewUser: boolean }>;
  completeProfile: (input: CompleteProfileInput) => Promise<UserDto>;
  logout: () => Promise<void>;
  reloadUser: () => Promise<void>;
  setUser: (u: UserDto) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [loading, setLoading] = useState(true);
  const qc = useQueryClient();

  // Restore the session from the refresh cookie on first load.
  useEffect(() => {
    const off = onAuthChange((auth) => setUser(auth?.user ?? null));
    // Usually already in flight (started in <head>); instant for visitors with no session.
    restoreSession()
      .then((auth) => setUser(auth?.user ?? null))
      .finally(() => setLoading(false));
    return () => {
      off();
    };
  }, []);

  const accept = useCallback((auth: AuthResponse) => {
    setAccessToken(auth.accessToken);
    setUser(auth.user);
    return auth.user;
  }, []);

  const login = useCallback(
    async (input: LoginInput) => accept(await api<AuthResponse>('/auth/login', { method: 'POST', body: input, noRefresh: true })),
    [accept],
  );
  const register = useCallback(
    async (input: RegisterInput) => accept(await api<AuthResponse>('/auth/register', { method: 'POST', body: input, noRefresh: true })),
    [accept],
  );
  const google = useCallback(
    async (idToken: string) => {
      const res = await api<AuthResponse & { isNewUser: boolean }>('/auth/google', { method: 'POST', body: { idToken }, noRefresh: true });
      return { user: accept(res), isNewUser: res.isNewUser };
    },
    [accept],
  );
  const completeProfile = useCallback(
    async (input: CompleteProfileInput) => accept(await api<AuthResponse>('/auth/complete-profile', { method: 'POST', body: input })),
    [accept],
  );
  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST', body: {}, noRefresh: true }).catch(() => undefined);
    setAccessToken(null);
    setUser(null);
    qc.clear();
  }, [qc]);
  const reloadUser = useCallback(async () => {
    setUser(await api<UserDto>('/auth/me'));
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, google, completeProfile, logout, reloadUser, setUser }),
    [user, loading, login, register, google, completeProfile, logout, reloadUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** Where a user should land after logging in. */
export function homeFor(user: UserDto): string {
  if (!user.profileCompleted) return '/complete-profile';
  if (user.role === 'ADMIN') return '/admin';
  if (user.role === 'SELLER') return '/seller';
  return '/browse';
}

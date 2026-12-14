import { useQueryClient } from '@tanstack/react-query';
import type { AuthResponse, CompleteProfileInput, LoginInput, RegisterInput, UserDto } from '@nootloop/shared';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getRefreshToken, onAuthChange, refreshSession, storeSession } from './api';

interface AuthState {
  user: UserDto | null;
  loading: boolean;
  login: (i: LoginInput) => Promise<UserDto>;
  register: (i: RegisterInput) => Promise<UserDto>;
  google: (idToken: string) => Promise<UserDto>;
  completeProfile: (i: CompleteProfileInput) => Promise<UserDto>;
  logout: () => Promise<void>;
  setUser: (u: UserDto) => void;
  reloadUser: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [loading, setLoading] = useState(true);
  const qc = useQueryClient();

  useEffect(() => {
    const off = onAuthChange((a) => setUser(a?.user ?? null));
    refreshSession().finally(() => setLoading(false));
    return off;
  }, []);

  const accept = useCallback(async (auth: AuthResponse) => {
    await storeSession(auth);
    setUser(auth.user);
    return auth.user;
  }, []);

  const login = useCallback(async (i: LoginInput) => accept(await api<AuthResponse>('/auth/login', { method: 'POST', body: i, noRefresh: true })), [accept]);
  const register = useCallback(async (i: RegisterInput) => accept(await api<AuthResponse>('/auth/register', { method: 'POST', body: i, noRefresh: true })), [accept]);
  const google = useCallback(async (idToken: string) => accept(await api<AuthResponse>('/auth/google', { method: 'POST', body: { idToken }, noRefresh: true })), [accept]);
  const completeProfile = useCallback(async (i: CompleteProfileInput) => accept(await api<AuthResponse>('/auth/complete-profile', { method: 'POST', body: i })), [accept]);
  const logout = useCallback(async () => {
    const refreshToken = await getRefreshToken();
    await api('/auth/logout', { method: 'POST', body: { refreshToken: refreshToken ?? undefined }, noRefresh: true }).catch(() => undefined);
    await storeSession(null);
    setUser(null);
    qc.clear();
  }, [qc]);
  const reloadUser = useCallback(async () => setUser(await api<UserDto>('/auth/me')), []);

  const value = useMemo(
    () => ({ user, loading, login, register, google, completeProfile, logout, setUser, reloadUser }),
    [user, loading, login, register, google, completeProfile, logout, reloadUser],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** First screen for each role: admins only get the admin panel (no customer Browse/home). */
export const homeFor = (role: UserDto['role']) => (role === 'ADMIN' ? '/admin' : role === 'SELLER' ? '/seller' : '/home');

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}

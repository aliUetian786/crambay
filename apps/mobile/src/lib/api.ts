import type { ApiError as ApiErrorBody, AuthResponse } from '@noteloop/shared';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * In development the API runs on the same computer as the Expo dev server, so we reuse the host
 * Expo Go loaded the app from (e.g. 192.168.1.20:8081 → http://192.168.1.20:4000/api). That keeps
 * working when the computer's LAN IP changes. EXPO_PUBLIC_API_URL is the fallback and is used in builds.
 */
function resolveApiUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  const devHost = __DEV__ ? Constants.expoConfig?.hostUri?.split(':')[0] : undefined;
  // Only a LAN IPv4 address (not localhost, and not a tunnel domain like *.exp.direct).
  if (devHost && /^\d{1,3}(\.\d{1,3}){3}$/.test(devHost) && !devHost.startsWith('127.')) {
    let port = '4000';
    let path = '/api';
    if (configured) {
      try {
        const u = new URL(configured);
        port = u.port || port;
        path = u.pathname || path;
      } catch {}
    }
    return `http://${devHost}:${port}${path}`;
  }
  return configured || 'http://10.0.2.2:4000/api';
}

export const API_URL = resolveApiUrl().replace(/\/$/, '');
export const API_ORIGIN = API_URL.replace(/\/api$/, '');

const REFRESH_KEY = 'noteloop.refreshToken';
const DEVICE_KEY = 'noteloop.deviceId';

/**
 * Random id for this phone, kept in SecureStore. The API uses it for the device limit
 * (max 2 devices per account; a new device 24 h after the last). Reinstalling the app = a new device on Android.
 */
let deviceIdPromise: Promise<string> | null = null;
export function getDeviceId(): Promise<string> {
  deviceIdPromise ??= (async () => {
    let id = await SecureStore.getItemAsync(DEVICE_KEY);
    if (!id || id.length < 16) {
      id = Crypto.randomUUID().replace(/[^A-Za-z0-9_-]/g, '');
      await SecureStore.setItemAsync(DEVICE_KEY, id);
    }
    return id;
  })();
  return deviceIdPromise;
}
const DEVICE_NAME = `NoteLoop app on ${Platform.OS === 'ios' ? 'iPhone' : Platform.OS === 'android' ? 'Android' : Platform.OS}`;
const deviceHeaders = async (): Promise<Record<string, string>> => ({ 'X-Device-Id': await getDeviceId(), 'X-Device-Name': DEVICE_NAME });

/** Why the last session ended (e.g. signed out from another device), shown once on the login screen. */
let endedReason: string | null = null;
export const takeSessionEndedReason = () => {
  const r = endedReason;
  endedReason = null;
  return r;
};

export class ApiError extends Error {
  status: number;
  errors?: Record<string, string[]>;
  code?: string;
  constructor(status: number, body: Partial<ApiErrorBody> & { code?: string }) {
    super(body.message || 'Something went wrong');
    this.status = status;
    this.errors = body.errors;
    this.code = body.code;
  }
}

// Access token in memory; refresh token in the OS keychain/keystore (SecureStore).
let accessToken: string | null = null;
let refreshing: Promise<AuthResponse | null> | null = null;
const listeners = new Set<(a: AuthResponse | null) => void>();

export const getAccessToken = () => accessToken;
export const onAuthChange = (fn: (a: AuthResponse | null) => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export async function storeSession(auth: AuthResponse | null) {
  accessToken = auth?.accessToken ?? null;
  if (auth?.refreshToken) await SecureStore.setItemAsync(REFRESH_KEY, auth.refreshToken);
  if (!auth) await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export const getRefreshToken = () => SecureStore.getItemAsync(REFRESH_KEY);

export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= (async () => {
    try {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) throw new Error('no session');
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await deviceHeaders()) },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
        if (body.code === 'DEVICE_SIGNED_OUT') endedReason = body.message ?? null;
        throw new Error('refresh failed');
      }
      const auth = (await res.json()) as AuthResponse;
      await storeSession(auth);
      listeners.forEach((l) => l(auth));
      return auth;
    } catch {
      await storeSession(null);
      listeners.forEach((l) => l(null));
      return null;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

interface Opts {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined | null>;
  noRefresh?: boolean;
}

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const qs = Object.entries(opts.query ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  const url = `${API_URL}${path}${qs ? `?${qs}` : ''}`;

  const device = await deviceHeaders();
  const doFetch = () => {
    const headers: Record<string, string> = { ...device };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    let body: BodyInit | undefined;
    if (opts.body instanceof FormData) body = opts.body;
    else if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
    return fetch(url, { method: opts.method ?? 'GET', headers, body });
  };

  let res: Response;
  try {
    res = await doFetch();
    if (res.status === 401 && !opts.noRefresh && (await refreshSession())) res = await doFetch();
  } catch {
    throw new ApiError(0, { message: "Can't reach NoteLoop. Check your internet connection." });
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = { message: text };
  }
  if (!res.ok) throw new ApiError(res.status, (data as Partial<ApiErrorBody>) ?? {});
  return data as T;
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

/** React Native's FormData file part. */
export const filePart = (uri: string, name: string, type: string) => ({ uri, name, type }) as unknown as Blob;

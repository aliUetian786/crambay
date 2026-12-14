import type { ApiError as ApiErrorBody, AuthResponse } from '@nootloop/shared';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api').replace(/\/$/, '');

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

/**
 * Random id for this browser, kept in localStorage. The API uses it for the device limit
 * (max 2 devices per account, a new one 24 h after the last). Clearing site data = a new device.
 */
const DEVICE_KEY = 'nl_device_id';
let deviceId: string | null = null;
export function getDeviceId(): string {
  if (deviceId) return deviceId;
  if (typeof window === 'undefined') return '';
  try {
    deviceId = localStorage.getItem(DEVICE_KEY);
    if (!deviceId || deviceId.length < 16) {
      deviceId = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '');
      localStorage.setItem(DEVICE_KEY, deviceId);
    }
  } catch {
    deviceId ??= `${Date.now()}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  }
  return deviceId;
}
const baseHeaders = (): Record<string, string> => ({ 'X-Client': 'web', 'X-Device-Id': getDeviceId() });

/** Why the last session ended, e.g. "You were signed out on this device" (shown on the login page). */
let endedReason: string | null = null;
export const takeSessionEndedReason = () => {
  const r = endedReason;
  endedReason = null;
  return r;
};

// The access token lives in memory only. The refresh token is an httpOnly cookie set by the API.
let accessToken: string | null = null;
let refreshing: Promise<AuthResponse | null> | null = null;
const listeners = new Set<(auth: AuthResponse | null) => void>();

export const getAccessToken = () => accessToken;
export const setAccessToken = (t: string | null) => {
  accessToken = t;
};
/** Notified whenever a refresh succeeds (new user data) or the session ends (null). */
export const onAuthChange = (fn: (auth: AuthResponse | null) => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Exchange the refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...baseHeaders() },
        body: '{}',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
        if (body.code === 'DEVICE_SIGNED_OUT' && accessToken) endedReason = body.message ?? null;
        throw new Error('refresh failed');
      }
      const auth = (await res.json()) as AuthResponse;
      accessToken = auth.accessToken;
      listeners.forEach((l) => l(auth));
      return auth;
    } catch {
      accessToken = null;
      listeners.forEach((l) => l(null));
      return null;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

type Body = Record<string, unknown> | unknown[] | FormData | undefined;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: Body;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Don't try to refresh on 401 (used by auth endpoints). */
  noRefresh?: boolean;
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  // API_URL may be relative ("/api" behind the Vercel proxy), so resolve it against the page origin.
  const url = new URL(`${API_URL}${path}`, typeof window === 'undefined' ? 'http://localhost' : window.location.origin);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }

  const doFetch = () => {
    const headers: Record<string, string> = baseHeaders();
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    let body: BodyInit | undefined;
    if (opts.body instanceof FormData) body = opts.body;
    else if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
    return fetch(url, { method: opts.method ?? 'GET', headers, body, credentials: 'include' });
  };

  let res = await doFetch();
  if (res.status === 401 && !opts.noRefresh) {
    const refreshed = await refreshSession();
    if (refreshed) res = await doFetch();
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? safeJson(text) : undefined;
  if (!res.ok) throw new ApiError(res.status, (data as Partial<ApiErrorBody>) ?? { message: res.statusText });
  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

/** First validation error for a field, for inline form messages. */
export const fieldError = (e: unknown, field: string) => (e instanceof ApiError ? e.errors?.[field]?.[0] : undefined);

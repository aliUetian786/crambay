import type { ApiError as ApiErrorBody, AuthResponse } from '@noteloop/shared';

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
 * (max 2 devices per account at a time). Clearing site data = a new device.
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
let restoring: Promise<AuthResponse | null> | null = null;
const listeners = new Set<(auth: AuthResponse | null) => void>();

/**
 * Session hint, kept in localStorage: '1' = this browser has a session, '0' = it has none. The refresh
 * cookie is httpOnly, so page JS can't see it; without the hint every anonymous visit would pay one
 * refresh round trip (to the API region and back) before the page knows nobody is logged in.
 */
const SESSION_KEY = 'nl_session';
const setSessionHint = (on: boolean) => {
  try {
    localStorage.setItem(SESSION_KEY, on ? '1' : '0');
  } catch {
    /* private mode: no hint, we just refresh as before */
  }
};
/** False only when we know there is no session: never logged in from this browser, or logged out. */
const maybeHasSession = () => {
  try {
    const d = localStorage.getItem(DEVICE_KEY);
    // Logging in always goes through api(), which stores a device id first: no id = never logged in here.
    return localStorage.getItem(SESSION_KEY) !== '0' && !!d && d.length >= 16;
  } catch {
    return true;
  }
};

export const getAccessToken = () => accessToken;
export const setAccessToken = (t: string | null) => {
  accessToken = t;
  setSessionHint(!!t);
};
/** Notified whenever a refresh succeeds (new user data) or the session ends (null). */
export const onAuthChange = (fn: (auth: AuthResponse | null) => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** A refresh answer as plain data (null = network error). Same shape as the early request in session-script.ts. */
interface RefreshResult {
  ok: boolean;
  status: number;
  body: unknown;
}
declare global {
  interface Window {
    /** Started by the inline script in <head>, before the app's JS has loaded. */
    __nlRestore?: Promise<RefreshResult | null>;
  }
}

function settle(r: RefreshResult | null): AuthResponse | null {
  if (r?.ok) {
    const auth = r.body as AuthResponse;
    accessToken = auth.accessToken;
    setSessionHint(true);
    listeners.forEach((l) => l(auth));
    return auth;
  }
  if (r) {
    const body = (r.body ?? {}) as { code?: string; message?: string };
    if (body.code === 'DEVICE_SIGNED_OUT' && accessToken) endedReason = body.message ?? null;
    // The API said no: remember it so later visits skip the call. Network errors keep the hint.
    if (r.status === 401 || r.status === 403) setSessionHint(false);
  }
  accessToken = null;
  listeners.forEach((l) => l(null));
  return null;
}

/** Joins the refresh in flight, if any: two refreshes with the same cookie would look like token theft to the API. */
function shareRefresh(p: Promise<RefreshResult | null>): Promise<AuthResponse | null> {
  refreshing = p
    .then(settle, () => settle(null))
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

/** Exchange the refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<AuthResponse | null> {
  // The first refresh of a page load is the session restore (it may already be running from <head>).
  if (!restoring) return restoreSession();
  return refreshing ?? startRefresh();
}

function startRefresh(): Promise<AuthResponse | null> {
  return shareRefresh(
    fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...baseHeaders() },
      body: '{}',
    }).then(
      async (res) => ({ ok: res.ok, status: res.status, body: await res.json().catch(() => ({})) }),
      () => null,
    ),
  );
}

/**
 * Restore the session once per page load. Uses the request the <head> script already started, so the
 * round trip overlaps with downloading and starting the app. Anonymous visitors skip it entirely.
 */
export function restoreSession(): Promise<AuthResponse | null> {
  if (restoring) return restoring;
  const early = typeof window !== 'undefined' ? window.__nlRestore : undefined;
  if (early) {
    window.__nlRestore = undefined;
    restoring = shareRefresh(early);
  } else if (typeof window === 'undefined' || !maybeHasSession()) {
    restoring = Promise.resolve(null);
  } else {
    restoring = startRefresh();
  }
  return restoring;
}

type Body = Record<string, unknown> | unknown[] | FormData | undefined;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: Body;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Don't try to refresh on 401 (used by auth endpoints). */
  noRefresh?: boolean;
  /**
   * Send without the login token. Only for public data that is the same for everyone (catalog, browse,
   * shared home feeds): such requests can be answered by the CDN near the user instead of the API region.
   */
  anonymous?: boolean;
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  // API_URL may be relative ("/api" behind the Vercel proxy), so resolve it against the page origin.
  const url = new URL(`${API_URL}${path}`, typeof window === 'undefined' ? 'http://localhost' : window.location.origin);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }

  const doFetch = () => {
    const headers: Record<string, string> = baseHeaders();
    if (accessToken && !opts.anonymous) headers.Authorization = `Bearer ${accessToken}`;
    let body: BodyInit | undefined;
    if (opts.body instanceof FormData) body = opts.body;
    else if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
    return fetch(url, { method: opts.method ?? 'GET', headers, body, credentials: 'include' });
  };

  let res = await doFetch();
  if (res.status === 401 && !opts.noRefresh && !opts.anonymous) {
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

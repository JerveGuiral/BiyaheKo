import type { AuthTokens, Problem } from '@biyaheko/shared-types';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { deviceKey, useAuth } from './auth';

/**
 * Where the API lives. Order: EXPO_PUBLIC_API_URL (set this for real servers) → in development,
 * the same computer that serves the Expo bundle (so a phone on the same Wi-Fi just works) →
 * the Android emulator's alias for the host PC.
 */
function devServerHost(): string | undefined {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.hostname;
  const hostUri = Constants.expoConfig?.hostUri ?? Constants.expoGoConfig?.debuggerHost;
  return hostUri?.split(':')[0];
}

const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
const host = devServerHost();
export const API_URL = (configured || (host ? `http://${host}:3000` : 'http://10.0.2.2:3000')).replace(/\/+$/, '').replace(/\/v1$/, '');

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly messageKey: string,
  ) {
    super(code);
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  form?: FormData;
  auth?: boolean;
  query?: Record<string, string | number | undefined>;
  timeoutMs?: number;
}

let refreshing: Promise<AuthTokens | null> | null = null;

/** One refresh at a time. A refusal means: introduce the phone again with its key. */
async function refreshTokens(): Promise<AuthTokens | null> {
  const current = useAuth.getState().tokens;
  if (!current) return null;
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${API_URL}/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
      if (res.status === 401 || res.status === 403) {
        useAuth.getState().setTokens(null);
        return null;
      }
      if (!res.ok) return null;
      const tokens = (await res.json()) as AuthTokens;
      useAuth.getState().setTokens(tokens);
      return tokens;
    } catch {
      // No signal: keep the tokens, the next call tries again.
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

let connecting: Promise<AuthTokens> | null = null;

/** Introduces this phone to the server. Nobody has to log in; the same key always gives the same account. */
async function connect(): Promise<AuthTokens> {
  connecting ??= (async () => {
    try {
      const tokens = await api<AuthTokens>('/auth/device', { method: 'POST', body: { deviceKey: await deviceKey() } });
      useAuth.getState().setTokens(tokens);
      return tokens;
    } finally {
      connecting = null;
    }
  })();
  return connecting;
}

export async function api<T>(path: string, opts: Options = {}, retried = false): Promise<T> {
  const qs = opts.query
    ? '?' +
      Object.entries(opts.query)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&')
    : '';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.auth) {
    const tokens = useAuth.getState().tokens ?? (await connect());
    headers.Authorization = `Bearer ${tokens.accessToken}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 15_000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/v1${path}${qs}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(0, 'network', 'errors.network');
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401 && opts.auth && !retried) {
    const fresh = await refreshTokens();
    if (fresh || !useAuth.getState().tokens) return api<T>(path, opts, true);
  }
  if (!res.ok) {
    let problem: Partial<Problem> = {};
    try {
      problem = (await res.json()) as Problem;
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, problem.code ?? 'generic', problem.messageKey ?? 'errors.generic');
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Translate an error into a message key that exists in i18n. */
export function errorKey(e: unknown): string {
  const known = ['network', 'validation_failed', 'rate_limited', 'too_far_from_route', 'auth_required'];
  if (e instanceof ApiError && known.includes(e.code)) return `errors.${e.code}`;
  return 'errors.generic';
}

/**
 * Typed fetch wrapper used by the web app to talk to the NeuronCRM API.
 *
 * Usage:
 *   const client = createApiClient({ baseUrl: import.meta.env.VITE_API_URL });
 *   const session = await client.signup({ ... });
 *   const me = await client.me();
 *
 * Auth state (access + refresh tokens) is held by a pluggable token store so
 * the web app can choose between localStorage, cookies, or an in-memory store.
 */
import type {
  AuthSession,
  ForgotPasswordRequest,
  LoginRequest,
  MeResponse,
  RefreshRequest,
  ResetPasswordRequest,
  SignupRequest,
  ApiError,
} from '@neuroncrm/types';

export interface TokenStore {
  getAccessToken(): string | null;
  getRefreshToken(): string | null;
  setTokens(session: AuthSession): void;
  clear(): void;
}

export const localStorageTokenStore: TokenStore = {
  getAccessToken: () =>
    typeof window === 'undefined' ? null : window.localStorage.getItem('ncrm.access'),
  getRefreshToken: () =>
    typeof window === 'undefined' ? null : window.localStorage.getItem('ncrm.refresh'),
  setTokens: (session) => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem('ncrm.access', session.accessToken);
    window.localStorage.setItem('ncrm.refresh', session.refreshToken);
  },
  clear: () => {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem('ncrm.access');
    window.localStorage.removeItem('ncrm.refresh');
  },
};

export class ApiClientError extends Error {
  status: number;
  code: string;
  details: unknown;
  constructor(status: number, body: ApiError) {
    super(body.error.message);
    this.status = status;
    this.code = body.error.code;
    this.details = body.error.details;
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  tokens?: TokenStore;
  /** Optional fetch impl (for tests / SSR). */
  fetchImpl?: typeof fetch;
}

export class ApiClient {
  private baseUrl: string;
  tokens: TokenStore;
  private fetchImpl: typeof fetch;
  // Refresh coordination so concurrent 401s only trigger one refresh.
  private refreshPromise: Promise<AuthSession | null> | null = null;

  constructor(opts: ApiClientOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/$/, '');
    this.tokens = opts.tokens ?? localStorageTokenStore;
    this.fetchImpl = opts.fetchImpl ?? fetch.bind(globalThis);
  }

  // ---------- Auth ----------
  async signup(body: SignupRequest): Promise<AuthSession> {
    return this.request<AuthSession>('POST', '/auth/signup', { body, auth: false });
  }

  async login(body: LoginRequest): Promise<AuthSession> {
    const session = await this.request<AuthSession>('POST', '/auth/login', {
      body,
      auth: false,
    });
    this.tokens.setTokens(session);
    return session;
  }

  async refresh(refreshToken: string): Promise<AuthSession> {
    return this.request<AuthSession>('POST', '/auth/refresh', {
      body: { refreshToken } satisfies RefreshRequest,
      auth: false,
    });
  }

  async logout(): Promise<void> {
    try {
      await this.request<void>('POST', '/auth/logout', {});
    } catch {
      // Even if the server-side revoke fails, we always clear local state.
    }
    this.tokens.clear();
  }

  async forgotPassword(body: ForgotPasswordRequest): Promise<void> {
    return this.request<void>('POST', '/auth/forgot-password', { body, auth: false });
  }

  async resetPassword(body: ResetPasswordRequest): Promise<void> {
    return this.request<void>('POST', '/auth/reset-password', { body, auth: false });
  }

  async me(): Promise<MeResponse> {
    return this.request<MeResponse>('GET', '/auth/me');
  }

  // ---------- Core request ----------
  async request<T>(
    method: string,
    path: string,
    opts: {
      body?: unknown;
      auth?: boolean;
      query?: Record<string, string | number | boolean | undefined>;
    } = {},
  ): Promise<T> {
    const doFetch = async (): Promise<Response> => {
      const url = new URL(this.baseUrl + path);
      if (opts.query) {
        for (const [k, v] of Object.entries(opts.query)) {
          if (v !== undefined) url.searchParams.set(k, String(v));
        }
      }
      const headers: Record<string, string> = {
        'content-type': 'application/json',
        accept: 'application/json',
      };
      if (opts.auth !== false) {
        const token = this.tokens.getAccessToken();
        if (token) headers.authorization = `Bearer ${token}`;
      }
      return this.fetchImpl(url.toString(), {
        method,
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        credentials: 'include',
      });
    };

    let res = await doFetch();

    // 401 → try one refresh
    if (res.status === 401 && opts.auth !== false) {
      const refreshed = await this.tryRefresh();
      if (refreshed) {
        res = await doFetch();
      } else {
        this.tokens.clear();
      }
    }

    if (res.status === 204) {
      return undefined as T;
    }

    const text = await res.text();
    const data = text.length > 0 ? (JSON.parse(text) as unknown) : null;

    if (!res.ok) {
      const err = data as ApiError | null;
      throw new ApiClientError(
        res.status,
        err ?? { error: { code: 'unknown_error', message: res.statusText } },
      );
    }

    if (method === 'POST' && path === '/auth/login' && data) {
      this.tokens.setTokens(data as AuthSession);
    }

    return data as T;
  }

  private async tryRefresh(): Promise<AuthSession | null> {
    const refreshToken = this.tokens.getRefreshToken();
    if (!refreshToken) return null;
    if (this.refreshPromise) return this.refreshPromise;

    const promise: Promise<AuthSession | null> = (async () => {
      try {
        const session = await this.refresh(refreshToken);
        this.tokens.setTokens(session);
        return session;
      } catch {
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    this.refreshPromise = promise;
    return promise;
  }
}

export function createApiClient(opts: ApiClientOptions): ApiClient {
  return new ApiClient(opts);
}

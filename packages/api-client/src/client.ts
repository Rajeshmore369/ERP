import { ProblemDetails, NavigationResponse, UserSession } from './types.js';

export interface ApiClientOptions {
  baseUrl: string;
  tenantHost?: string;
  token?: string;
  credentials?: RequestCredentials;
}

export class CampusErpClient {
  private baseUrl: string;
  private tenantHost?: string;
  private token?: string;
  private credentials?: RequestCredentials;

  constructor(options: ApiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.tenantHost = options.tenantHost;
    this.token = options.token;
    this.credentials = options.credentials || 'include';
  }

  setToken(token?: string) {
    this.token = token;
  }

  setTenantHost(host?: string) {
    this.tenantHost = host;
  }

  private async request<T>(endpoint: string, init: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const headers = new Headers(init.headers);

    headers.set('Accept', 'application/json');
    if (!headers.has('Content-Type') && init.body && typeof init.body === 'string') {
      headers.set('Content-Type', 'application/json');
    }

    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    if (this.tenantHost) {
      headers.set('Host', this.tenantHost);
      headers.set('x-tenant-domain', this.tenantHost);
    }

    const response = await fetch(url, {
      ...init,
      headers,
      credentials: this.credentials,
    });

    if (!response.ok) {
      let problem: ProblemDetails;
      try {
        problem = (await response.json()) as ProblemDetails;
      } catch {
        problem = {
          title: response.statusText || 'An unexpected error occurred',
          status: response.status,
          code: 'UNKNOWN_ERROR',
        };
      }
      throw problem;
    }

    if (response.status === 204) {
      return null as unknown as T;
    }

    return (await response.json()) as T;
  }

  // --- Auth endpoints ---
  async login(payload: { email?: string; mobile?: string; password?: string; otp?: string }) {
    return this.request<{ session: UserSession; token?: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async logout() {
    return this.request<void>('/auth/logout', { method: 'POST' });
  }

  async getMe() {
    return this.request<UserSession>('/me');
  }

  async getNavigation() {
    return this.request<NavigationResponse>('/me/navigation');
  }

  // --- Shared services ---
  async getLookupValues(listCode: string) {
    return this.request<any[]>(`/shared/lookups/${listCode}`);
  }

  async nextNumber(purpose: string, scope?: string) {
    return this.request<{ number: string }>(`/shared/numbers/next`, {
      method: 'POST',
      body: JSON.stringify({ purpose, scope }),
    });
  }

  // --- Generic API calls ---
  async get<T>(path: string) {
    return this.request<T>(path, { method: 'GET' });
  }

  async post<T>(path: string, body: any) {
    return this.request<T>(path, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async put<T>(path: string, body: any) {
    return this.request<T>(path, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  async delete<T>(path: string) {
    return this.request<T>(path, { method: 'DELETE' });
  }
}

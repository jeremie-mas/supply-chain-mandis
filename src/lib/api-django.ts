/**
 * Client API TypeScript pour communiquer avec le backend Django REST Framework.
 */

const API_BASE_URL = import.meta.env.VITE_DJANGO_API_URL || 'http://127.0.0.1:8000/api/v1';

export interface AuthTokens {
  access: string;
  refresh: string;
}

export class DjangoApiClient {
  private static getAccessToken(): string | null {
    return localStorage.getItem('django_access_token');
  }

  public static setTokens(tokens: AuthTokens): void {
    localStorage.setItem('django_access_token', tokens.access);
    localStorage.setItem('django_refresh_token', tokens.refresh);
  }

  public static clearTokens(): void {
    localStorage.removeItem('django_access_token');
    localStorage.removeItem('django_refresh_token');
  }

  public static async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const token = this.getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      // Token expiré ou invalide
      this.clearTokens();
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Erreur API (${response.status})`);
    }

    return response.json();
  }

  // Auth helpers
  public static async login(email: string, password: string): Promise<AuthTokens> {
    const tokens = await this.request<AuthTokens>('/auth/token/', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    this.setTokens(tokens);
    return tokens;
  }

  public static async getMe() {
    return this.request('/auth/me/');
  }

  // Resource helpers
  public static async getProducts() {
    return this.request('/catalog/products/');
  }

  public static async getStocks() {
    return this.request('/inventory/stocks/');
  }

  public static async getOrders() {
    return this.request('/orders/orders/');
  }

  public static async getExpeditions() {
    return this.request('/deliveries/expeditions/');
  }
}

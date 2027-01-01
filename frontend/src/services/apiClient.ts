/**
 * HTTP client wrapper for communicating with the SHAMS Node.js REST API.
 */
export class ApiClient {
  private readonly baseUrl: string;
  private authToken: string | null = null;

  /**
   * Creates a new API client instance.
   *
   * @param baseUrl Root URL of the backend server (e.g., http://localhost:4000/api).
   */
  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  /**
   * Returns the normalized root API URL.
   */
  public getBaseUrl(): string {
    return this.baseUrl;
  }

  /**
   * Returns the currently active bearer token, if set.
   */
  public getToken(): string | null {
    return this.authToken;
  }

  /**
   * Updates the bearer token attached to subsequent requests.
   *
   * @param token JWT access token or null to clear authentication.
   */
  public setToken(token: string | null): void {
    this.authToken = token;
  }

  /**
   * Executes a JSON request against the backend API.
   *
   * @typeParam T Expected response payload type.
   * @param path Relative endpoint path starting with '/'.
   * @param init Standard fetch options.
   * @returns Parsed JSON response body.
   */
  public async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };

    if (this.authToken) {
      headers.Authorization = `Bearer ${this.authToken}`;
    }

    const response = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data?.message || `Request failed with status ${response.status}`);
    }

    return data as T;
  }
}

export const apiClient = new ApiClient(
  process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api'
);

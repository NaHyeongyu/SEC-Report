export const ADMIN_ACCESS_TOKEN_STORAGE_KEY = "investment.admin.access_token";
export const ADMIN_USERNAME_STORAGE_KEY = "investment.admin.username";

export function loadAdminAccessToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  const value = window.localStorage.getItem(ADMIN_ACCESS_TOKEN_STORAGE_KEY)?.trim();
  return value ? value : null;
}

export function saveAdminSession(accessToken: string, username?: string): void {
  if (typeof window === "undefined") {
    return;
  }

  const token = accessToken.trim();
  if (!token) {
    clearAdminSession();
    return;
  }

  window.localStorage.setItem(ADMIN_ACCESS_TOKEN_STORAGE_KEY, token);
  if (username?.trim()) {
    window.localStorage.setItem(ADMIN_USERNAME_STORAGE_KEY, username.trim());
  }
}

export function loadAdminUsername(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  const value = window.localStorage.getItem(ADMIN_USERNAME_STORAGE_KEY)?.trim();
  return value ? value : null;
}

export function clearAdminSession(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(ADMIN_ACCESS_TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(ADMIN_USERNAME_STORAGE_KEY);
}

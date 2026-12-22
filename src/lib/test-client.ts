const STORAGE_KEY = "prowider_test_secret";

export function getStoredTestSecret(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(STORAGE_KEY);
}

export function setStoredTestSecret(secret: string) {
  window.sessionStorage.setItem(STORAGE_KEY, secret);
}

export function clearStoredTestSecret() {
  window.sessionStorage.removeItem(STORAGE_KEY);
}

export async function callTestApi<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<{ ok: boolean; status: number; data: T }> {
  const secret = getStoredTestSecret() ?? "";
  const res = await fetch(path, {
    method: options.method ?? (options.body ? "POST" : "GET"),
    headers: {
      "content-type": "application/json",
      "x-test-secret": secret,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => null)) as T;
  return { ok: res.ok, status: res.status, data };
}

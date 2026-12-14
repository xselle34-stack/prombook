/** Storage accepted by Supabase's `auth.storage` option. */
export interface PreviewAuthStorage {
  getItem: (key: string) => string | null | Promise<string | null>;
  setItem: (key: string, value: string) => void | Promise<void>;
  removeItem: (key: string) => void | Promise<void>;
}

/** Returns localStorage when available, or undefined so Supabase keeps the session in memory. */
export function brokeredPreviewStorage(): PreviewAuthStorage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    // Probe to detect quota or access errors.
    localStorage.getItem("__storage_probe__");
    return localStorage;
  } catch {
    return undefined;
  }
}

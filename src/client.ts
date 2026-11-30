import { createClient } from "@supabase/supabase-js";
export const base = import.meta.env.BASE_URL;
export const projectUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  "https://whjlrshgjozyjembfevd.supabase.co";
export const publishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_caMaa8IW0h7XEmBovJ_0Hg_dtigV636";
export const sb = createClient(projectUrl, publishableKey, {
  global: {
    fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
  },
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: "pkce",
    storageKey: "family-hub-auth-v1",
  },
});
export async function login(switching = false) {
  if (/^#\/[a-z0-9/-]+$/i.test(location.hash))
    sessionStorage.setItem("fh-return", location.hash);
  const { error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: location.origin + base,
      queryParams: switching ? { prompt: "select_account" } : {},
    },
  });
  if (error) throw error;
}
export async function rpc<T>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await sb.rpc(name, args);
  if (error)
    throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}
export function safeUrl(input: unknown) {
  try {
    const u = new URL(String(input));
    return ["http:", "https:"].includes(u.protocol) ? u.href : undefined;
  } catch {
    return undefined;
  }
}
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" }).format(
    new Date(),
  );
export const stamp = (date: string) =>
  new Date(date)
    .toLocaleString("sv-SE", { timeZone: "Asia/Taipei", hour12: false })
    .slice(0, 16)
    .replaceAll("-", "/");
export const uuid = () => crypto.randomUUID();

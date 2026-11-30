// Read-only checks. Prints status and provider flags without tokens or family content.
const project =
  process.env.VITE_SUPABASE_URL || "https://whjlrshgjozyjembfevd.supabase.co";
const apikey =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_caMaa8IW0h7XEmBovJ_0Hg_dtigV636";
const auth = await fetch(new URL("/auth/v1/settings", project), {
  headers: { apikey },
  signal: AbortSignal.timeout(20000),
});
const settings = await auth.json();
const records = await fetch(
  new URL("/rest/v1/records?select=id&limit=0", project),
  { headers: { apikey }, signal: AbortSignal.timeout(20000) },
);
console.log(
  JSON.stringify(
    {
      auth_status: auth.status,
      google_provider: settings.external?.google,
      anonymous_table_status: records.status,
      postgrest_code: records.ok ? null : (await records.json()).code,
    },
    null,
    2,
  ),
);

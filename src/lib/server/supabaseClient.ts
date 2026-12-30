// Server-only Supabase PostgREST client. Never import in client components.

export function getSupabaseConfig(): { url: string; serviceKey: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (url && serviceKey) {
    return { url, serviceKey };
  }
  if (process.env.NODE_ENV === "production" && process.env.DAWAMIN_DEMO_LOGIN !== "enabled") {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in production");
  }
  return null;
}

export async function supabaseRest<T>(
  path: string,
  init?: RequestInit & { prefer?: string }
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error("Supabase is not configured");
  }

  const headers: Record<string, string> = {
    apikey: cfg.serviceKey,
    Authorization: `Bearer ${cfg.serviceKey}`,
    "Content-Type": "application/json",
  };
  if (init?.prefer) {
    headers["Prefer"] = init.prefer;
  }

  const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers as Record<string, string> | undefined),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Supabase REST error ${res.status}: ${text.slice(0, 200)}`);
  }

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return undefined as T;
  }
  const raw = await res.text();
  if (!raw) return undefined as T;
  return JSON.parse(raw) as T;
}

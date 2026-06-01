import "server-only";

import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

/**
 * Supabase client for Server Components, Server Actions, and Route Handlers.
 *
 * Reads/writes the auth cookies via Next's async `cookies()` store. Cookie
 * writes from a plain Server Component render are swallowed (Next disallows
 * them) — the proxy (middleware) is responsible for refreshing the session
 * cookie, so that's expected and safe.
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component render — ignore. The proxy keeps
            // the session fresh on the next request.
          }
        },
      },
    },
  );
}

/**
 * Cookie-less anon client for cached public reads (`use cache`).
 *
 * `use cache` functions cannot touch request-scoped data like cookies, so the
 * cookie-bound client above can't be used there. This client carries no
 * session — the anon Postgres role still sees only RLS-public rows (i.e.
 * published articles), which is exactly what the public site renders.
 */
export function createSupabasePublicClient() {
  const { createClient } = require("@supabase/supabase-js") as typeof import("@supabase/supabase-js");
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

/**
 * Service-role client — bypasses RLS. Use ONLY in trusted server code
 * (e.g. seed scripts, admin-only jobs). Never expose to the browser.
 */
export function createSupabaseAdminClient() {
  const { createClient } = require("@supabase/supabase-js") as typeof import("@supabase/supabase-js");
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

import { createServerSupabase } from "@/lib/supabase/server";

/** The signed-in user for an API route, or null. Approval is enforced by RLS on every table. */
export async function apiUser() {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return userId ? { supabase, userId } : null;
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

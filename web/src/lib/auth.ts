import type { SupabaseClient } from "@supabase/supabase-js";

export async function startGoogleLogin(
  supabase: Pick<SupabaseClient, "auth">,
  origin: string,
): Promise<{ ok: true } | { ok: false }> {
  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${origin}/auth/callback` },
    });
    return error ? { ok: false } : { ok: true };
  } catch {
    return { ok: false };
  }
}

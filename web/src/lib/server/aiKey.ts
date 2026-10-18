import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptSecret } from "./crypto";

/**
 * The Gemini key to use for this person: their own (decrypted on the server only) if they saved one,
 * else the app's shared key (GEMINI_API_KEY, the admin's) so friends never have to make one. Null if neither.
 */
export async function loadMyKey(supabase: SupabaseClient, userId: string): Promise<string | null> {
  return (await loadOwnKey(supabase, userId)) ?? (process.env.GEMINI_API_KEY || null);
}

/** Only the person's own saved key. */
export async function loadOwnKey(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const secret = process.env.AI_KEY_SECRET;
  if (!secret) return null;
  const { data } = await supabase.from("ai_keys").select("ciphertext, iv, tag").eq("user_id", userId).maybeSingle();
  if (!data) return null;
  try {
    return decryptSecret(data, secret);
  } catch {
    return null;
  }
}

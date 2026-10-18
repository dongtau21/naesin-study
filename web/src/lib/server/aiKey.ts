import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptSecret } from "./crypto";

/**
 * The Gemini key to use for this person: their own (decrypted on the server only) if they saved one,
 * else the app's shared key (GEMINI_API_KEY, the admin's) so friends never have to make one. Null if neither.
 */
export async function loadMyKey(supabase: SupabaseClient, userId: string): Promise<string | null> {
  return (await loadOwnKey(supabase, userId)) ?? (process.env.GEMINI_API_KEY || null);
}

/** Friends' keys they agreed to share for group work (reading shared materials, making questions), in random order. */
export async function loadGroupKeys(supabase: SupabaseClient): Promise<string[]> {
  const secret = process.env.AI_KEY_SECRET;
  if (!secret) return [];
  const { data } = await supabase.rpc("group_ai_keys");
  const keys: string[] = [];
  for (const row of (data as { ciphertext: string; iv: string; tag: string }[] | null) ?? []) {
    try {
      keys.push(decryptSecret(row, secret));
    } catch {
      // a key sealed with an older secret: skip it
    }
  }
  // spread the load so one friend's limit isn't always the first to go
  return keys.sort(() => Math.random() - 0.5);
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

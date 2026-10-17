import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptSecret } from "./crypto";

/** The caller's own Gemini key, decrypted on the server only. Null if none saved or it can't be opened. */
export async function loadMyKey(supabase: SupabaseClient, userId: string): Promise<string | null> {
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

import type { SupabaseClient } from "@supabase/supabase-js";

type Me = { supabase: SupabaseClient; userId: string };

/** All my pack progress blobs. Empty until migration 0021 is run (the device copy keeps working). */
export async function listProgress(me: Me): Promise<Record<string, unknown>> {
  const { data } = await me.supabase.from("pack_progress").select("pack_id, data");
  const out: Record<string, unknown> = {};
  for (const r of data ?? []) out[r.pack_id as string] = r.data;
  return out;
}

export async function saveProgress(me: Me, packId: string, data: object): Promise<"ok" | "setup" | "failed"> {
  const { error } = await me.supabase.from("pack_progress").upsert({ user_id: me.userId, pack_id: packId, data, updated_at: new Date().toISOString() });
  return error ? (error.code === "42P01" ? "setup" : "failed") : "ok";
}

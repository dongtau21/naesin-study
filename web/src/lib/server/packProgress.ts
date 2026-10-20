import type { SupabaseClient } from "@supabase/supabase-js";
import { openWrongs } from "@/lib/packSteps";
import { getPack } from "./packs";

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

export type PackWrong = { pack_id: string; title: string; subject: string; count: number };

/** 오답 노트의 팩 부분: 팩마다 아직 못 고친 오답 수 (진도 기록에서 셈). 다시 맞히면 빠진다. */
export async function packWrongs(me: Me): Promise<PackWrong[]> {
  const all = await listProgress(me);
  const out: PackWrong[] = [];
  for (const [id, data] of Object.entries(all)) {
    const pack = getPack(id);
    if (!pack) continue;
    const count = openWrongs(data as Parameters<typeof openWrongs>[0]).length;
    if (count) out.push({ pack_id: id, title: pack.title, subject: pack.subject, count });
  }
  return out.sort((a, b) => (getPack(a.pack_id)?.order ?? 0) - (getPack(b.pack_id)?.order ?? 0));
}

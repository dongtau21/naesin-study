import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_BUDDY, isBuddyId, type BuddyId } from "./buddies";

/** Settings that follow the account across devices (profiles.prefs). */
export type Prefs = { sound: boolean; buddy: BuddyId; start: "basics" | "placement" | null; placed: boolean };

export const DEFAULT_PREFS: Prefs = { sound: true, buddy: DEFAULT_BUDDY, start: null, placed: false };

export function parsePrefs(raw: unknown): Prefs {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    sound: typeof r.sound === "boolean" ? r.sound : DEFAULT_PREFS.sound,
    // keep a known buddy even before its pictures arrive, so a save never drops the choice
    buddy: isBuddyId(r.buddy) ? r.buddy : DEFAULT_PREFS.buddy,
    start: r.start === "basics" || r.start === "placement" ? r.start : null,
    placed: r.placed === true,
  };
}

type Client = Pick<SupabaseClient, "auth" | "from">;

export async function loadPrefs(supabase: Client): Promise<Prefs> {
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return DEFAULT_PREFS;
    const { data: row, error } = await supabase.from("profiles").select("prefs").eq("id", data.user.id).maybeSingle();
    return error ? DEFAULT_PREFS : parsePrefs(row?.prefs);
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function savePrefs(supabase: Client, prefs: Prefs): Promise<{ ok: boolean }> {
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return { ok: false };
    const { data: rows, error } = await supabase.from("profiles").update({ prefs }).eq("id", data.user.id).select("id");
    return { ok: !error && rows?.length === 1 };
  } catch {
    return { ok: false };
  }
}

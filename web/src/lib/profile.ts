import type { SupabaseClient } from "@supabase/supabase-js";

export type Grade = 1 | 2 | 3;
export type Status = "pending" | "approved" | "paused";

type Client = Pick<SupabaseClient, "auth" | "from">;

export async function saveSchool(supabase: Client, input: { school: string; grade: Grade }): Promise<{ ok: boolean }> {
  const school = input.school.trim();
  if (!school) return { ok: false };
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return { ok: false };
    const { error } = await supabase.from("profiles").update({ school, grade: input.grade }).eq("id", data.user.id);
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export async function fetchStatus(supabase: Client): Promise<Status | null> {
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return null;
    const { data: row } = await supabase.from("profiles").select("status").eq("id", data.user.id).maybeSingle();
    return (row?.status as Status | undefined) ?? null;
  } catch {
    return null;
  }
}

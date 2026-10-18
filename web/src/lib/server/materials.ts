import { cache } from "react";
import type { MaterialKind } from "@/lib/materials";
import { createServerSupabase } from "@/lib/supabase/server";

export type MaterialRow = {
  id: string;
  kind: MaterialKind;
  title: string;
  status: string;
  progress: number;
  total: number;
  created_at: string;
  mine: boolean;
};

/** My materials and my group's shared ones, newest first; [] if they can't be read. */
export const getMyMaterials = cache(async function getMyMaterials(): Promise<MaterialRow[]> {
  try {
    const supabase = await createServerSupabase();
    const { data: auth } = await supabase.auth.getClaims();
    const me = auth?.claims?.sub;
    if (!me) return [];
    const { data } = await supabase
      .from("materials")
      .select("id, owner_id, kind, title, status, progress, total, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    // Someone else's half-uploaded material is noise; my own stays visible so I can delete it.
    return (data ?? [])
      .filter((m) => m.status !== "uploading" || m.owner_id === me)
      .map(({ owner_id, ...m }) => ({ ...m, mine: owner_id === me }) as MaterialRow);
  } catch {
    return [];
  }
});

/** Range text per subject of the current exam, to prefill which PDF pages to read. */
export async function getExamRanges(): Promise<Record<string, string>> {
  try {
    const supabase = await createServerSupabase();
    const { data: auth } = await supabase.auth.getClaims();
    const me = auth?.claims?.sub;
    if (!me) return {};
    const { data: exam } = await supabase.from("exams").select("id").eq("user_id", me).maybeSingle();
    if (!exam) return {};
    const { data } = await supabase.from("exam_subjects").select("subject, range_text").eq("exam_id", exam.id);
    return Object.fromEntries((data ?? []).filter((r) => r.range_text).map((r) => [r.subject, r.range_text as string]));
  } catch {
    return {};
  }
}

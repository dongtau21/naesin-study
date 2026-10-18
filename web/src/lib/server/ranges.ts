import type { SupabaseClient } from "@supabase/supabase-js";
import { parsePageRanges, type PageRange } from "@/lib/pageRanges";

type Me = { supabase: SupabaseClient; userId: string };

/** My exam's page intervals per subject ("24~40쪽, 52~60쪽"); a subject without page numbers isn't listed. */
export async function examPageRanges(me: Me): Promise<Partial<Record<string, PageRange[]>>> {
  const { data: exam } = await me.supabase.from("exams").select("id").eq("user_id", me.userId).maybeSingle();
  if (!exam) return {};
  const { data } = await me.supabase.from("exam_subjects").select("subject, range_text").eq("exam_id", exam.id);
  const out: Partial<Record<string, PageRange[]>> = {};
  for (const r of data ?? []) {
    const ranges = parsePageRanges(r.range_text as string | null);
    if (ranges.length) out[r.subject as string] = ranges;
  }
  return out;
}

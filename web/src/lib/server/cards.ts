import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, review } from "@/lib/srs";
import { studyDate } from "@/lib/setup";

type Me = { supabase: SupabaseClient; userId: string };

export type ReviewCard = { concept_id: string; name: string; summary: string; evidence: string; subject: string | null; stuck: boolean; reps: number };

/** After a stone: its concepts become review cards (due tomorrow); concepts missed twice are marked 막힘. */
export async function addCardsAfterStone(me: Me, conceptIds: string[], stuckIds: string[]) {
  const tomorrow = addDays(studyDate(new Date()), 1);
  if (conceptIds.length) {
    await me.supabase
      .from("cards")
      .upsert(conceptIds.map((concept_id) => ({ user_id: me.userId, concept_id, due: tomorrow })), { onConflict: "user_id,concept_id", ignoreDuplicates: true });
  }
  if (stuckIds.length) {
    await me.supabase.from("cards").update({ stuck: true, due: tomorrow, interval_days: 1 }).eq("user_id", me.userId).in("concept_id", stuckIds);
  }
}

/** Cards due today or earlier, 막힘 first. */
export async function dueCards(me: Me): Promise<{ cards: ReviewCard[]; total: number }> {
  const today = studyDate(new Date());
  const [{ data }, { count }] = await Promise.all([
    me.supabase
      .from("cards")
      .select("concept_id, stuck, reps, due, concepts(name, summary, evidence, subject)")
      .eq("user_id", me.userId)
      .lte("due", today)
      .order("stuck", { ascending: false })
      .order("due")
      .limit(60),
    me.supabase.from("cards").select("concept_id", { count: "exact", head: true }).eq("user_id", me.userId),
  ]);
  const cards = (data ?? []).flatMap((r) => {
    const c = r.concepts as unknown as { name: string; summary: string; evidence: string; subject: string | null } | null;
    return c ? [{ concept_id: r.concept_id as string, stuck: r.stuck as boolean, reps: r.reps as number, ...c }] : [];
  });
  return { cards, total: count ?? 0 };
}

/** 알아 / 몰라 on one card. */
export async function reviewCard(me: Me, conceptId: string, known: boolean) {
  const { data: card } = await me.supabase
    .from("cards")
    .select("interval_days, reps, lapses, stuck")
    .eq("user_id", me.userId)
    .eq("concept_id", conceptId)
    .maybeSingle();
  if (!card) return { ok: false as const };
  const { data: exam } = await me.supabase.from("exams").select("exam_date").eq("user_id", me.userId).maybeSingle();
  const next = review(card, known, studyDate(new Date()), (exam?.exam_date as string | undefined) ?? null);
  const { error } = await me.supabase
    .from("cards")
    .update({ ...next, last_reviewed_at: new Date().toISOString() })
    .eq("user_id", me.userId)
    .eq("concept_id", conceptId);
  return { ok: !error, due: next.due };
}

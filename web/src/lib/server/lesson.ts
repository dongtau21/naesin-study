import type { SupabaseClient } from "@supabase/supabase-js";
import { conceptStateAfter, lessonResult, type LessonQuestion } from "@/lib/lesson";
import type { Stone } from "@/lib/planner";
import { studyDate } from "@/lib/setup";
import { getTodayPlan } from "./today";

type Me = { supabase: SupabaseClient; userId: string };

/** Today's stone and its questions, in the stone's order. Null if it isn't one of today's stones. */
export async function getLesson(me: Me, stoneId: string): Promise<{ stone: Stone; questions: LessonQuestion[]; index: number; total: number } | null> {
  const plan = await getTodayPlan(me);
  const index = plan?.stones.findIndex((s) => s.id === stoneId) ?? -1;
  if (!plan || index < 0) return null;
  const stone = plan.stones[index];
  const { data } = await me.supabase
    .from("questions")
    .select("id, concept_id, type, prompt, choices, answer, explanation, evidence, difficulty")
    .in("id", stone.question_ids);
  const byId = new Map(((data ?? []) as LessonQuestion[]).map((q) => [q.id, q]));
  const questions = stone.question_ids.map((id) => byId.get(id)).filter((q): q is LessonQuestion => !!q);
  return { stone, questions, index, total: plan.stones.length };
}

export type SentAttempt = { questionId: string; correct: boolean; ms: number; retry: boolean; given?: unknown; score?: number };

/**
 * Save a finished stone: every answer, the stone marked done, and each concept's progress.
 * Finishing twice (double tap, retry after a network error) doesn't double-count.
 */
export async function finishStone(me: Me, stoneId: string, sent: SentAttempt[]) {
  const today = studyDate(new Date());
  const { data: planRow } = await me.supabase
    .from("daily_plans")
    .select("stones")
    .eq("user_id", me.userId)
    .eq("study_date", today)
    .maybeSingle();
  const stones = (planRow?.stones as Stone[] | undefined) ?? [];
  const stone = stones.find((s) => s.id === stoneId);
  if (!stone) return { ok: false as const, reason: "notfound" };

  const valid = sent.filter((a) => stone.question_ids.includes(a.questionId)).slice(0, 40);
  const attempts = valid.map((a) => ({ id: a.questionId, correct: !!a.correct, ms: Math.max(0, Math.min(3_600_000, Math.round(a.ms))), retry: !!a.retry }));
  const result = lessonResult(attempts);
  if (stone.status === "done") return { ok: true as const, result, already: true };

  // concept of each question (for answers + progress)
  const { data: qs } = await me.supabase.from("questions").select("id, concept_id").in("id", stone.question_ids);
  const conceptOf = new Map((qs ?? []).map((q) => [q.id as string, q.concept_id as string]));

  const rows = valid
    .filter((a) => conceptOf.has(a.questionId))
    .map((a) => ({
      user_id: me.userId,
      question_id: a.questionId,
      concept_id: conceptOf.get(a.questionId)!,
      study_date: today,
      stone_id: stoneId,
      correct: !!a.correct,
      given: a.given === undefined ? null : a.given,
      score: typeof a.score === "number" ? Math.max(0, Math.min(40, Math.round(a.score))) : null,
      ms: Math.max(0, Math.min(3_600_000, Math.round(a.ms))),
    }));
  if (rows.length) {
    const { error } = await me.supabase.from("answers").insert(rows);
    if (error) return { ok: false as const, reason: "failed" };
  }

  const next = stones.map((s) => (s.id === stoneId ? { ...s, status: "done" as const } : s));
  const { error: planError } = await me.supabase.from("daily_plans").update({ stones: next }).eq("user_id", me.userId).eq("study_date", today);
  if (planError) return { ok: false as const, reason: "failed" };

  // progress per concept: never go back from known; count first-try rights and wrongs
  const { data: prev } = await me.supabase
    .from("concept_progress")
    .select("concept_id, state, correct, wrong")
    .eq("user_id", me.userId)
    .in("concept_id", stone.concept_ids);
  const before = new Map((prev ?? []).map((p) => [p.concept_id as string, p]));
  const state = conceptStateAfter(stone.stage, result.accuracy);
  const progress = stone.concept_ids.map((cid) => {
    const p = before.get(cid);
    const mine = valid.filter((a) => !a.retry && conceptOf.get(a.questionId) === cid);
    return {
      user_id: me.userId,
      concept_id: cid,
      state: p?.state === "known" ? "known" : state,
      correct: (p?.correct ?? 0) + mine.filter((a) => a.correct).length,
      wrong: (p?.wrong ?? 0) + mine.filter((a) => !a.correct).length,
      last_seen_at: new Date().toISOString(),
    };
  });
  await me.supabase.from("concept_progress").upsert(progress);

  return { ok: true as const, result, doneToday: next.filter((s) => s.status === "done").length, totalToday: next.length };
}

/** Minutes studied on a day (hidden timer: the sum of answer times). */
export async function minutesOn(me: Me, day: string) {
  const { data } = await me.supabase.from("answers").select("ms").eq("user_id", me.userId).eq("study_date", day).limit(2000);
  return Math.round((data ?? []).reduce((s, r) => s + (r.ms as number), 0) / 60000);
}

import type { SupabaseClient } from "@supabase/supabase-js";
import type { LessonQuestion } from "@/lib/lesson";
import { inRanges } from "@/lib/pageRanges";
import { studyDate, SUBJECTS, type SubjectId } from "@/lib/setup";
import { examPageRanges } from "./ranges";

type Me = { supabase: SupabaseClient; userId: string };

/** 10 per subject, spread over the exam range (user's choice, 2026-10-19). */
export const PER_SUBJECT = 10;

/** Pick `n` items spread across the list: the start, the middle, the end of the range. */
export function spread<T>(list: T[], n: number): T[] {
  if (list.length <= n) return list;
  return Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]);
}

type Tagged = LessonQuestion & { subject: string };

/**
 * 내 실력 확인 (적응형): up to 10 questions per exam subject, spread over the range (inside its page intervals).
 * Each starts at the concept's hardest question; `easier` holds that concept's easiest one, which the screen
 * swaps in for the next question after a miss — right answers keep it hard, wrong ones make it easier.
 */
export async function placementQuestions(me: Me): Promise<{ questions: Tagged[]; easier: Record<string, Tagged> }> {
  const all = await pick(me);
  return { questions: all.filter((q) => !q.easierFor), easier: Object.fromEntries(all.filter((q) => q.easierFor).map((q) => [q.easierFor!, q])) };
}

async function pick(me: Me): Promise<(Tagged & { easierFor?: string })[]> {
  const { data: exam } = await me.supabase.from("exams").select("exam_subjects(subject)").eq("user_id", me.userId).maybeSingle();
  const picked = ((exam?.exam_subjects as { subject: string }[] | null) ?? []).map((s) => s.subject);
  const subjects = SUBJECTS.map((s) => s.id).filter((id) => picked.includes(id));
  const { data } = await me.supabase
    .from("concepts")
    .select("id, subject, created_at, page, photo, questions(id, concept_id, type, prompt, choices, answer, explanation, evidence, difficulty, verified)")
    .in("subject", subjects.length ? subjects : SUBJECTS.map((s) => s.id))
    .order("created_at")
    .limit(1000);
  const ranges = await examPageRanges(me);
  const out: (Tagged & { easierFor?: string })[] = [];
  for (const subject of subjects.length ? subjects : (SUBJECTS.map((s) => s.id) as SubjectId[])) {
    const concepts = (data ?? []).filter(
      (c) => c.subject === subject && inRanges(c.page as number | null, ranges[subject] ?? []) && (c.questions as { verified: boolean; type: string }[]).some((q) => q.verified && q.type !== "essay"),
    );
    for (const c of spread(concepts, PER_SUBJECT)) {
      const qs = (c.questions as (LessonQuestion & { verified: boolean })[]).filter((q) => q.verified && q.type !== "essay");
      // the hardest objective question says the most about what's already known
      const sorted = [...qs].sort((a, b) => b.difficulty - a.difficulty);
      const q = sorted[0];
      const easy = sorted[sorted.length - 1];
      const shape = (x: LessonQuestion) => ({ subject, id: x.id, concept_id: x.concept_id, type: x.type, prompt: x.prompt, choices: x.choices, answer: x.answer, explanation: x.explanation, evidence: x.evidence, difficulty: x.difficulty });
      if (q) out.push(shape(q));
      if (q && easy && easy.id !== q.id && easy.difficulty < q.difficulty) out.push({ ...shape(easy), easierFor: q.id });
    }
  }
  return out;
}

export type PlacementSent = { questionId: string; correct: boolean; ms: number };

/**
 * Save the check: right = that concept is known (skipped in plans), wrong = learning (planned first).
 * A partial check (quit early) still counts what was answered; only a complete one marks the check done.
 */
export async function finishPlacement(me: Me, sent: PlacementSent[], complete: boolean) {
  const questions = await pick(me);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const valid = sent.filter((a) => byId.has(a.questionId)).slice(0, 4 * PER_SUBJECT);
  const today = studyDate(new Date());
  if (valid.length) {
    const { error } = await me.supabase.from("answers").insert(
      valid.map((a) => ({
        user_id: me.userId,
        question_id: a.questionId,
        concept_id: byId.get(a.questionId)!.concept_id,
        study_date: today,
        stone_id: "placement",
        correct: !!a.correct,
        ms: Math.max(0, Math.min(3_600_000, Math.round(a.ms))),
      })),
    );
    if (error) return { ok: false as const, reason: "failed" };
    await me.supabase.from("concept_progress").upsert(
      valid.map((a) => ({
        user_id: me.userId,
        concept_id: byId.get(a.questionId)!.concept_id,
        state: a.correct ? "known" : "learning",
        correct: a.correct ? 1 : 0,
        wrong: a.correct ? 0 : 1,
        last_seen_at: new Date().toISOString(),
      })),
    );
  }
  if (complete) {
    const { data: profile } = await me.supabase.from("profiles").select("prefs").eq("id", me.userId).maybeSingle();
    await me.supabase
      .from("profiles")
      .update({ prefs: { ...((profile?.prefs as Record<string, unknown> | null) ?? {}), placed: true } })
      .eq("id", me.userId);
  }
  // per subject: right / asked
  const bySubject = new Map<string, { right: number; total: number }>();
  for (const a of valid) {
    const subject = byId.get(a.questionId)!.subject;
    const s = bySubject.get(subject) ?? { right: 0, total: 0 };
    s.total++;
    if (a.correct) s.right++;
    bySubject.set(subject, s);
  }
  return { ok: true as const, subjects: [...bySubject.entries()].map(([subject, s]) => ({ subject, ...s })) };
}
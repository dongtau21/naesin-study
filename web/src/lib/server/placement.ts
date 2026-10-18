import type { SupabaseClient } from "@supabase/supabase-js";
import type { LessonQuestion } from "@/lib/lesson";
import { studyDate, SUBJECTS, type SubjectId } from "@/lib/setup";

type Me = { supabase: SupabaseClient; userId: string };

export const PER_SUBJECT = 3;

/** Pick `n` items spread across the list: the start, the middle, the end of the range. */
export function spread<T>(list: T[], n: number): T[] {
  if (list.length <= n) return list;
  return Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]);
}

/** 내 실력 확인: 3 questions per exam subject from the start, middle and end of the range, practice-level first. */
export async function placementQuestions(me: Me): Promise<LessonQuestion[]> {
  // the lesson screen doesn't need the subject; it stays extra data on the object
  return pick(me);
}

async function pick(me: Me): Promise<(LessonQuestion & { subject: string })[]> {
  const { data: exam } = await me.supabase.from("exams").select("exam_subjects(subject)").eq("user_id", me.userId).maybeSingle();
  const picked = ((exam?.exam_subjects as { subject: string }[] | null) ?? []).map((s) => s.subject);
  const subjects = SUBJECTS.map((s) => s.id).filter((id) => picked.includes(id));
  const { data } = await me.supabase
    .from("concepts")
    .select("id, subject, created_at, page, photo, questions(id, concept_id, type, prompt, choices, answer, explanation, evidence, difficulty, verified)")
    .in("subject", subjects.length ? subjects : SUBJECTS.map((s) => s.id))
    .order("created_at")
    .limit(1000);
  const out: (LessonQuestion & { subject: string })[] = [];
  for (const subject of subjects.length ? subjects : (SUBJECTS.map((s) => s.id) as SubjectId[])) {
    const concepts = (data ?? []).filter((c) => c.subject === subject && (c.questions as { verified: boolean; type: string }[]).some((q) => q.verified && q.type !== "essay"));
    for (const c of spread(concepts, PER_SUBJECT)) {
      const qs = (c.questions as (LessonQuestion & { verified: boolean })[]).filter((q) => q.verified && q.type !== "essay");
      // the hardest objective question says the most about what's already known
      const q = [...qs].sort((a, b) => b.difficulty - a.difficulty)[0];
      if (q) out.push({ subject, id: q.id, concept_id: q.concept_id, type: q.type, prompt: q.prompt, choices: q.choices, answer: q.answer, explanation: q.explanation, evidence: q.evidence, difficulty: q.difficulty });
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
  const valid = sent.filter((a) => byId.has(a.questionId)).slice(0, 30);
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
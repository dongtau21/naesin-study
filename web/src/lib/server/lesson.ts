import type { SupabaseClient } from "@supabase/supabase-js";
import { conceptStateAfter, lessonResult, type ConceptCard, type LessonQuestion } from "@/lib/lesson";
import type { Stone } from "@/lib/planner";
import { studyDate } from "@/lib/setup";
import { addCardsAfterStone, reviewCard } from "./cards";
import { conceptCards } from "./conceptCards";
import { streakAfterSave } from "./records";
import { getTodayPlan } from "./today";

type Me = { supabase: SupabaseClient; userId: string };

/**
 * Today's stone and its questions, in the stone's order. Null if it isn't one of today's stones.
 * 이해하기 stones also bring a 개념 설명 card for each concept (explain first, then check — 원 §6 ①).
 */
export async function getLesson(me: Me, stoneId: string): Promise<{ stone: Stone; questions: LessonQuestion[]; cards: ConceptCard[]; index: number; total: number } | null> {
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
  const cards = stone.stage === "understand" ? await conceptCards(me, stone.concept_ids) : [];
  return { stone, questions, cards, index, total: plan.stones.length };
}

export type SentAttempt = { questionId: string; correct: boolean; ms: number; retry: boolean; given?: unknown; score?: number; helped?: boolean };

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
      // a warm-up is review: it never moves a concept back or forward, the cards do that
      state: p?.state === "known" ? "known" : stone.stage === "warmup" ? (p?.state ?? "learning") : state,
      correct: (p?.correct ?? 0) + mine.filter((a) => a.correct).length,
      wrong: (p?.wrong ?? 0) + mine.filter((a) => !a.correct).length,
      last_seen_at: new Date().toISOString(),
    };
  });
  await me.supabase.from("concept_progress").upsert(progress);

  // review cards: every concept of the stone; missed twice in this stone = 막힘 카드
  // ...or the AI teacher was called on it (원 §7)
  const stuck = stone.concept_ids.filter(
    (cid) => valid.filter((a) => !a.correct && conceptOf.get(a.questionId) === cid).length >= 2 || valid.some((a) => a.helped && conceptOf.get(a.questionId) === cid),
  );
  if (stone.stage === "warmup") {
    // each reviewed card: all right → further out, any miss → back tomorrow
    for (const cid of stone.concept_ids) {
      const mine = valid.filter((a) => !a.retry && conceptOf.get(a.questionId) === cid);
      if (mine.length) await reviewCard(me, cid, mine.every((a) => a.correct));
    }
  } else await addCardsAfterStone(me, stone.concept_ids, stuck);

  const streak = await streakAfterSave(me, rows.reduce((s, r) => s + r.ms, 0), 1);
  // the session goes straight on to the next stone (원 §6: 하루 = 한 번에 쭉)
  const up = next.find((s) => s.status !== "done");
  const upNext = up ? { id: up.id, title: up.title } : null;
  return { ok: true as const, result, doneToday: next.filter((s) => s.status === "done").length, totalToday: next.length, streak, upNext };
}

/** Minutes studied on a day (hidden timer: the sum of answer times). */
export async function minutesOn(me: Me, day: string) {
  const [{ data }, { data: packs }] = await Promise.all([
    me.supabase.from("answers").select("ms").eq("user_id", me.userId).eq("study_date", day).limit(2000),
    me.supabase.from("pack_activity").select("ms").eq("user_id", me.userId).eq("study_date", day).limit(5000),
  ]);
  return Math.round([...(data ?? []), ...(packs ?? [])].reduce((s, r) => s + (r.ms as number), 0) / 60000);
}

export type WrongConcept = { concept_id: string; name: string; subject: string | null; wrong: number; question_ids: string[]; last: string };

/** 오답 노트: questions whose latest answer was wrong (last 60 days), grouped by concept, most recent first. Solving one again clears it. */
export async function wrongNotes(me: Me): Promise<WrongConcept[]> {
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10);
  const { data } = await me.supabase
    .from("answers")
    .select("question_id, concept_id, correct, created_at, concepts(name, subject)")
    .eq("user_id", me.userId)
    .gte("study_date", since)
    .order("created_at", { ascending: false })
    .limit(2000);
  const groups = new Map<string, WrongConcept>();
  const latest = new Set<string>();
  for (const r of data ?? []) {
    // newest first: the first answer seen for a question is its current state
    if (latest.has(r.question_id as string)) continue;
    latest.add(r.question_id as string);
    if (r.correct) continue;
    const c = r.concepts as unknown as { name: string; subject: string | null } | null;
    if (!c) continue;
    const g = groups.get(r.concept_id as string) ?? { concept_id: r.concept_id as string, name: c.name, subject: c.subject, wrong: 0, question_ids: [], last: r.created_at as string };
    g.wrong++;
    if (!g.question_ids.includes(r.question_id as string)) g.question_ids.push(r.question_id as string);
    groups.set(g.concept_id, g);
  }
  return [...groups.values()];
}

/** A review lesson made of the questions I missed on one concept (not part of today's plan). */
export async function reviewLesson(me: Me, conceptId: string): Promise<{ stone: Stone; questions: LessonQuestion[] } | null> {
  const notes = await wrongNotes(me);
  const g = notes.find((n) => n.concept_id === conceptId);
  if (!g) return null;
  const { data } = await me.supabase
    .from("questions")
    .select("id, concept_id, type, prompt, choices, answer, explanation, evidence, difficulty")
    .in("id", g.question_ids.slice(0, 8));
  const questions = (data ?? []) as LessonQuestion[];
  if (!questions.length) return null;
  return {
    stone: {
      id: `review-${conceptId}`,
      stage: "practice",
      subject: (g.subject ?? "english") as Stone["subject"],
      title: g.name,
      concept_ids: [conceptId],
      question_ids: questions.map((q) => q.id),
      status: "todo",
    },
    questions,
  };
}

/** Finished a review: keep the answers; all right on the first try counts as 알아 for the card. */
export async function finishReview(me: Me, conceptId: string, sent: SentAttempt[]) {
  const lesson = await reviewLesson(me, conceptId);
  if (!lesson) return { ok: false as const, reason: "notfound" };
  const valid = sent.filter((a) => lesson.stone.question_ids.includes(a.questionId)).slice(0, 40);
  const result = lessonResult(valid.map((a) => ({ id: a.questionId, correct: !!a.correct, ms: a.ms, retry: !!a.retry })));
  const today = studyDate(new Date());
  const rows = valid.map((a) => ({
    user_id: me.userId,
    question_id: a.questionId,
    concept_id: conceptId,
    study_date: today,
    stone_id: "review",
    correct: !!a.correct,
    given: a.given === undefined ? null : a.given,
    score: typeof a.score === "number" ? Math.max(0, Math.min(40, Math.round(a.score))) : null,
    ms: Math.max(0, Math.min(3_600_000, Math.round(a.ms))),
  }));
  if (rows.length) {
    const { error } = await me.supabase.from("answers").insert(rows);
    if (error) return { ok: false as const, reason: "failed" };
  }
  await addCardsAfterStone(me, [conceptId], []);
  await reviewCard(me, conceptId, result.accuracy === 100);
  const streak = await streakAfterSave(me, rows.reduce((s, r) => s + r.ms, 0), 0);
  return { ok: true as const, result, streak };
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { studyDate, SUBJECTS, type SubjectId } from "@/lib/setup";
import { getPack } from "./packs";
import { bestStreak, buildDays, shiftDay, streakChange, streakOf, weekOf, type Streak, type StudyDay, type WeekDay } from "@/lib/streak";

type Me = { supabase: SupabaseClient; userId: string };
const PAGE = 1000;
/** How far back streaks and stats look (a 내신 cycle is ~2 months). */
const HISTORY_DAYS = 120;

/** One answer, or (팩) one answer or one step of reading — `step` rows add time but are not answers. */
type AnswerRow = { study_date: string; ms: number; correct: boolean; concept_id: string; subject?: string; step?: boolean };

/** Supabase hands out at most 1000 rows per request, so read in pages. */
async function answersSince(me: Me, since: string): Promise<AnswerRow[]> {
  const out: AnswerRow[] = [];
  for (let from = 0; from < 30 * PAGE; from += PAGE) {
    const { data } = await me.supabase
      .from("answers")
      .select("study_date, ms, correct, concept_id")
      .eq("user_id", me.userId)
      .gte("study_date", since)
      .order("id")
      .range(from, from + PAGE - 1);
    out.push(...((data ?? []) as AnswerRow[]));
    if (!data || data.length < PAGE) break;
  }
  // 팩 공부 (0022 이전이면 테이블이 없어 그냥 빈 채로)
  for (let from = 0; from < 30 * PAGE; from += PAGE) {
    const { data, error } = await me.supabase
      .from("pack_activity")
      .select("study_date, ms, correct, kind, pack_id")
      .eq("user_id", me.userId)
      .gte("study_date", since)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) break;
    for (const r of data ?? []) out.push({ study_date: r.study_date, ms: r.ms, correct: !!r.correct, concept_id: "", subject: getPack(r.pack_id)?.subject, step: r.kind === "step" });
    if (!data || data.length < PAGE) break;
  }
  return out;
}

async function history(me: Me) {
  const today = studyDate(new Date());
  const since = shiftDay(today, -HISTORY_DAYS);
  const [answers, { data: plans }] = await Promise.all([
    answersSince(me, since),
    me.supabase.from("daily_plans").select("study_date, stones").eq("user_id", me.userId).gte("study_date", since),
  ]);
  return { today, answers, days: buildDays(answers, plans ?? []) };
}

const empty = (date: string): StudyDay => ({ date, minutes: 0, done: 0, total: 0 });

/** The flame on the home top bar. */
export async function getStreak(me: Me): Promise<Streak> {
  const { today, days } = await history(me);
  return streakOf(days, today);
}

export type SubjectRecord = { subject: SubjectId; total: number; known: number; learning: number; answered: number; accuracy: number | null };
export type Records = {
  streak: Streak;
  best: number;
  week: WeekDay[];
  today: StudyDay;
  totals: { minutes: number; answers: number; days: number };
  subjects: SubjectRecord[];
};

/** 기록 탭: streak, this week, today, and how far each exam subject has come. */
export async function getRecords(me: Me): Promise<Records> {
  const [{ today, answers, days }, { data: exam }, { data: progress }] = await Promise.all([
    history(me),
    me.supabase.from("exams").select("exam_subjects(subject)").eq("user_id", me.userId).maybeSingle(),
    me.supabase.from("concept_progress").select("concept_id, state").eq("user_id", me.userId),
  ]);
  const picked = ((exam?.exam_subjects as { subject: string }[] | null) ?? []).map((s) => s.subject);
  const subjects = SUBJECTS.map((s) => s.id).filter((id) => picked.includes(id));
  const { data: concepts } = subjects.length
    ? await me.supabase.from("concepts").select("id, subject").in("subject", subjects).limit(PAGE)
    : { data: [] as { id: string; subject: string }[] };

  const subjectOf = new Map((concepts ?? []).map((c) => [c.id as string, c.subject as SubjectId]));
  const state = new Map((progress ?? []).map((p) => [p.concept_id as string, p.state as string]));
  // accuracy: the last 30 days, so early struggles fade out as you improve
  const recent = shiftDay(today, -30);
  const bySubject = subjects.map((subject): SubjectRecord => {
    const ids = [...subjectOf].filter(([, s]) => s === subject).map(([id]) => id);
    const mine = answers.filter((a) => !a.step && a.study_date >= recent && (subjectOf.get(a.concept_id) ?? a.subject) === subject);
    return {
      subject,
      total: ids.length,
      known: ids.filter((id) => state.get(id) === "known").length,
      learning: ids.filter((id) => state.get(id) === "learning").length,
      answered: mine.length,
      accuracy: mine.length ? Math.round((mine.filter((a) => a.correct).length / mine.length) * 100) : null,
    };
  });

  return {
    streak: streakOf(days, today),
    best: bestStreak(days),
    week: weekOf(days, today),
    today: days.get(today) ?? empty(today),
    totals: {
      minutes: Math.floor(answers.reduce((s, a) => s + a.ms, 0) / 60_000),
      answers: answers.filter((a) => !a.step).length,
      days: [...days.values()].filter((d) => d.minutes > 0 || d.done > 0).length,
    },
    subjects: bySubject,
  };
}

/**
 * After a stone or a review is saved: did it keep today's streak or finish the day?
 * `addedMs`/`addedDone` are what was just saved, so "before" is today minus them.
 */
export async function streakAfterSave(me: Me, addedMs: number, addedDone: number) {
  const { today, answers, days } = await history(me);
  const after = days.get(today) ?? empty(today);
  const todayMs = answers.filter((a) => a.study_date === today).reduce((s, a) => s + a.ms, 0);
  const before = { ...after, minutes: Math.floor(Math.max(0, todayMs - addedMs) / 60_000), done: Math.max(0, after.done - addedDone) };
  const { count } = streakOf(days, today);
  return { count, week: weekOf(days, today), ...streakChange(before, after) };
}

export type StreakNews = Awaited<ReturnType<typeof streakAfterSave>>;

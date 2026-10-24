import type { SupabaseClient } from "@supabase/supabase-js";
import { studyDate, SUBJECTS, type SubjectId } from "@/lib/setup";
import { getPack, listPacks } from "./packs";
import { listProgress } from "./packProgress";
import { openWrongs } from "@/lib/packSteps";
import { parsePrefs, type Prefs } from "@/lib/prefs";
import type { PlanPrefs } from "@/lib/plan";
import { EMPTY_REST, restBlock, ticketsLeft } from "@/lib/rest";
import { EMPTY_SHOP, walletOf, type Wallet } from "@/lib/shop";
import { counts, dayMark } from "@/lib/streak";
import { bestStreak, buildDays, shiftDay, streakChange, streakOf, weekOf, type Streak, type StudyDay, type WeekDay } from "@/lib/streak";

type Me = { supabase: SupabaseClient; userId: string };
const PAGE = 1000;
/** How far back streaks and stats look (a 내신 cycle is ~2 months). */
const HISTORY_DAYS = 120;

/** One answer, or (팩) one answer or one step of reading — `step` rows add time but are not answers. */
type AnswerRow = { study_date: string; ms: number; correct: boolean; concept_id: string; subject?: string; step?: boolean; pack?: string };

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
    for (const r of data ?? []) out.push({ study_date: r.study_date, ms: r.ms, correct: !!r.correct, concept_id: "", subject: getPack(r.pack_id)?.subject, step: r.kind === "step", pack: r.pack_id });
    if (!data || data.length < PAGE) break;
  }
  return out;
}

async function myPrefs(me: Me): Promise<Prefs> {
  const { data } = await me.supabase.from("profiles").select("prefs").eq("id", me.userId).maybeSingle();
  return parsePrefs(data?.prefs);
}

async function history(me: Me) {
  const today = studyDate(new Date());
  const since = shiftDay(today, -HISTORY_DAYS);
  const [answers, { data: plans }, prefs] = await Promise.all([
    answersSince(me, since),
    me.supabase.from("daily_plans").select("study_date, stones").eq("user_id", me.userId).gte("study_date", since),
    myPrefs(me).catch(() => parsePrefs(null)),
  ]);
  // 휴식권 쓴 날은 연속일로 쳐 준다
  return { today, answers, prefs, days: buildDays(answers, plans ?? [], prefs.rest?.days ?? []) };
}

/** 돌을 끝낸 날짜별 개수 (팩 진도의 doneAt) — 보석 계산용 */
function stonesByDay(progress: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const data of Object.values(progress)) {
    const at = (data as { doneAt?: Record<string, string> } | null)?.doneAt ?? {};
    for (const d of Object.values(at)) if (typeof d === "string") out[d] = (out[d] ?? 0) + 1;
  }
  return out;
}

/** 지갑: 보석 = 기록에서 번 것 − 쓴 것 (상점·홈 위 💎) */
export async function getWallet(me: Me): Promise<{ wallet: Wallet; prefs: Prefs; today: string; streak: Streak; examDate: string | null }> {
  const [{ today, days, prefs }, progress, { data: exam }] = await Promise.all([
    history(me),
    listProgress(me).catch(() => ({}) as Record<string, unknown>),
    me.supabase.from("exams").select("exam_date").eq("user_id", me.userId).maybeSingle(),
  ]);
  const kept = [...days.values()].filter((d) => counts(dayMark(d)) && dayMark(d) !== "rest").length;
  const wallet = walletOf({ stonesByDay: stonesByDay(progress), keptDays: kept, best: bestStreak(days) }, prefs.shop ?? EMPTY_SHOP);
  return { wallet, prefs, today, streak: streakOf(days, today), examDate: (exam?.exam_date as string | undefined) ?? null };
}

const empty = (date: string): StudyDay => ({ date, minutes: 0, done: 0, total: 0 });

/** The flame on the home top bar. */
export async function getStreak(me: Me): Promise<Streak & { gems?: number; flame?: string }> {
  const { wallet, prefs, streak } = await getWallet(me);
  return { ...streak, gems: wallet.gems, flame: prefs.shop?.wear.flame };
}

export type SubjectRecord = { subject: SubjectId; total: number; known: number; learning: number; answered: number; accuracy: number | null };
export type RangeProgress = {
  pct: number;
  done: number;
  total: number;
  bySubject: { subject: string; done: number; total: number }[];
  /** 최근 7일 하루 평균 돌 */
  pace: number;
  /** 지금 속도면 1회독 끝나는 날 (속도 0이면 null) */
  endAt: string | null;
  examDate: string | null;
  /** 정답률: 이번 주·지난주 */
  week: number | null;
  lastWeek: number | null;
  weakest: { packId: string; title: string; subject: string; accuracy: number; wrongs: number } | null;
};
export type Records = {
  streak: Streak;
  range: RangeProgress;
  rest: { left: number; free: number; extra: number; today: boolean; block: string | null };
  title?: string;
  flame?: string;
  card?: string;
  /** 분량 (성적 → '이걸로 분량 맞추기') */
  plan: PlanPrefs | null;
  best: number;
  week: WeekDay[];
  today: StudyDay;
  totals: { minutes: number; answers: number; days: number };
  subjects: SubjectRecord[];
};

/** 기록 탭: streak, this week, today, and how far each exam subject has come. */
export async function getRecords(me: Me): Promise<Records> {
  const [{ today, answers, days, prefs }, { data: exam }, { data: progress }, packProgress] = await Promise.all([
    history(me),
    me.supabase.from("exams").select("exam_date, exam_subjects(subject)").eq("user_id", me.userId).maybeSingle(),
    me.supabase.from("concept_progress").select("concept_id, state").eq("user_id", me.userId),
    listProgress(me).catch(() => ({}) as Record<string, unknown>),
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

  const examDate = (exam?.exam_date as string | undefined) ?? null;
  const rest = prefs.rest ?? EMPTY_REST;
  const t = ticketsLeft(rest, today);
  return {
    streak: streakOf(days, today),
    range: rangeOf(packProgress, prefs.hidden ?? [], answers, today, examDate),
    rest: { left: t.total, free: t.free, extra: t.extra, today: rest.days.includes(today), block: restBlock(rest, today, examDate) },
    title: prefs.shop?.wear.title,
    flame: prefs.shop?.wear.flame,
    card: prefs.shop?.wear.card,
    plan: prefs.plan ?? null,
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

/** 기록 A: 시험 범위(숨긴 단원 뺀 팩) 1회독 진도 %, 지금 속도면 언제 끝나는지, 정답률·약한 단원 */
function rangeOf(progress: Record<string, unknown>, hidden: string[], answers: AnswerRow[], today: string, examDate: string | null): RangeProgress {
  const packs = listPacks().filter((p) => !hidden.includes(p.id));
  const by = new Map<string, { done: number; total: number }>();
  let done = 0;
  let total = 0;
  let recent = 0;
  const weekAgo = shiftDay(today, -6);
  for (const p of packs) {
    const g = progress[p.id] as { done?: string; stages?: string[]; max?: number; doneAt?: Record<string, string> } | undefined;
    const n = p.stages.filter((st) => !!g && (!!g.done || (g.stages ? g.stages.includes(st.key) : (g.max ?? 0) >= st.to))).length;
    done += n;
    total += p.stages.length;
    const b = by.get(p.subject) ?? { done: 0, total: 0 };
    by.set(p.subject, { done: b.done + n, total: b.total + p.stages.length });
    for (const d of Object.values(g?.doneAt ?? {})) if (d >= weekAgo && d <= today) recent++;
  }
  const pace = Math.round((recent / 7) * 10) / 10;
  const left = total - done;
  const endAt = left === 0 ? today : pace > 0 ? shiftDay(today, Math.ceil(left / pace) - 1) : null;
  const acc = (from: string, to: string) => {
    const xs = answers.filter((a) => !a.step && a.study_date >= from && a.study_date <= to);
    return xs.length ? Math.round((xs.filter((a) => a.correct).length / xs.length) * 100) : null;
  };
  // 약한 단원: 최근 30일 팩 문제 5개 이상 푼 단원 중 정답률 제일 낮은 곳
  const since = shiftDay(today, -30);
  const per = new Map<string, { n: number; ok: number }>();
  for (const a of answers)
    if (a.pack && !a.step && a.study_date >= since) {
      const x = per.get(a.pack) ?? { n: 0, ok: 0 };
      per.set(a.pack, { n: x.n + 1, ok: x.ok + (a.correct ? 1 : 0) });
    }
  let weakest: RangeProgress["weakest"] = null;
  for (const [id, x] of per) {
    if (x.n < 5) continue;
    const pk = getPack(id);
    if (!pk) continue;
    const accuracy = Math.round((x.ok / x.n) * 100);
    if (!weakest || accuracy < weakest.accuracy) weakest = { packId: id, title: pk.title, subject: pk.subject, accuracy, wrongs: openWrongs(progress[id] as Parameters<typeof openWrongs>[0]).length };
  }
  return {
    pct: total ? Math.round((done / total) * 100) : 0,
    done,
    total,
    bySubject: [...by].map(([subject, v]) => ({ subject, ...v })),
    pace,
    endAt,
    examDate,
    week: acc(weekAgo, today),
    lastWeek: acc(shiftDay(today, -13), shiftDay(today, -7)),
    weakest,
  };
}

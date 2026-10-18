import type { SupabaseClient } from "@supabase/supabase-js";
import { inRanges } from "@/lib/pageRanges";
import { examPageRanges } from "./ranges";
import { adjustFor, CONDITION_MINUTES, minutesNeededPerDay, planToday, type Stone } from "@/lib/planner";
import { studyDate, SUBJECTS, type SubjectId } from "@/lib/setup";

type Me = { supabase: SupabaseClient; userId: string };
const PAGE = 1000;
const PREVIEW_CONDITION = 2;

export type TodayStats = { concepts: number; ready: number; toGenerate: number; minutesNeeded: number; examDate: string | null };

type ConceptRow = {
  id: string;
  name: string;
  subject: string;
  page: number | null;
  photo: number | null;
  material_id: string;
  questions: { id: string; type: string; difficulty: number; verified: boolean }[];
};

/** Everything the planner needs, read with my session (RLS decides what I can see). */
async function planInputs(me: Me) {
  const { data: exam } = await me.supabase.from("exams").select("id, exam_date").eq("user_id", me.userId).maybeSingle();
  if (!exam) return null;
  const { data: subs } = await me.supabase.from("exam_subjects").select("subject, level, target_grade").eq("exam_id", exam.id);
  const subjects = (subs ?? []).map((s) => s.subject as SubjectId);
  const levels = Object.fromEntries(
    (subs ?? []).filter((s) => s.level !== null).map((s) => [s.subject, { level: s.level as number, target: (s.target_grade as number | null) ?? null }]),
  );

  // Questions come embedded with their concept (no giant id list in the URL).
  const { data: concepts } = await me.supabase
    .from("concepts")
    .select("id, name, subject, page, photo, material_id, questions(id, type, difficulty, verified)")
    .in("subject", subjects.length ? subjects : SUBJECTS.map((s) => s.id))
    .order("created_at")
    .limit(PAGE);
  // 시험 범위 쪽 밖의 개념은 길에 안 나와요 (subjects with page intervals only)
  const ranges = await examPageRanges(me);
  const list = ((concepts ?? []) as ConceptRow[]).filter((c) => inRanges(c.page, ranges[c.subject] ?? []));

  const today = studyDate(new Date());
  const weekAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: progress }, { data: due }, { data: answers }, { data: marks }] = await Promise.all([
    me.supabase.from("concept_progress").select("concept_id, state").eq("user_id", me.userId),
    // warm-up: cards due today, 막힘 first
    me.supabase.from("cards").select("concept_id").eq("user_id", me.userId).lte("due", today).order("stuck", { ascending: false }).order("due").limit(20),
    // last week's answers → difficulty per subject (review/placement answers count too)
    me.supabase.from("answers").select("concept_id, correct").eq("user_id", me.userId).gte("study_date", weekAgo).limit(1000),
    // 쌤 강조 from the AI teacher (empty until migration 0012 has run)
    me.supabase.from("emphasis").select("concept_id").eq("user_id", me.userId),
  ]);
  const state = new Map((progress ?? []).map((p) => [p.concept_id, p.state as "new" | "learning" | "known"]));

  // Upload order of materials, then page/photo inside each.
  const materialRank = new Map<string, number>();
  for (const c of list) if (!materialRank.has(c.material_id)) materialRank.set(c.material_id, materialRank.size);

  const questions: Record<string, { id: string; type: string; difficulty: number }[]> = {};
  for (const c of list) {
    const verified = (c.questions ?? []).filter((q) => q.verified);
    if (verified.length) questions[c.id] = verified.map(({ id, type, difficulty }) => ({ id, type, difficulty }));
  }

  const subjectOf = new Map(list.map((c) => [c.id, c.subject as SubjectId]));
  const tally = new Map<SubjectId, { right: number; n: number }>();
  for (const a of answers ?? []) {
    const subject = subjectOf.get(a.concept_id as string);
    if (!subject) continue;
    const t = tally.get(subject) ?? { right: 0, n: 0 };
    t.n++;
    if (a.correct) t.right++;
    tally.set(subject, t);
  }
  const recent = Object.fromEntries([...tally].map(([k, t]) => [k, { accuracy: Math.round((t.right / t.n) * 100), answered: t.n }]));

  return {
    examDate: exam.exam_date as string,
    levels,
    recent,
    warmup: (due ?? []).map((d) => d.concept_id as string),
    emphasis: (marks ?? []).map((m) => m.concept_id as string),
    names: new Map(list.map((c) => [c.id, c.name])),
    concepts: list.map((c) => ({
      id: c.id,
      subject: c.subject as SubjectId,
      order: materialRank.get(c.material_id)! * 100_000 + (c.page ?? c.photo ?? 0),
      state: state.get(c.id) ?? ("new" as const),
    })),
    questions,
  };
}

type Inputs = NonNullable<Awaited<ReturnType<typeof planInputs>>>;

/** The planner's stones, titled with the concepts they cover ("현재완료 · 관계대명사 what"). */
function plan(input: Inputs, condition: number): Stone[] {
  const today = studyDate(new Date());
  return planToday({ ...input, today, examDate: input.examDate, condition }).map((s) => ({
    ...s,
    title: s.concept_ids.map((id) => input.names.get(id) ?? "").filter(Boolean).join(" · ").slice(0, 80) || s.title,
  }));
}

export async function todayStats(me: Me): Promise<TodayStats> {
  const input = await planInputs(me);
  if (!input) return { concepts: 0, ready: 0, toGenerate: 0, minutesNeeded: 0, examDate: null };
  const empty = input.concepts.filter((c) => !input.questions[c.id]?.length).map((c) => c.id);
  // Concepts resting after repeated generation failures aren't "still to make".
  let resting = 0;
  if (empty.length) {
    const { data } = await me.supabase.rpc("resting_concepts", { ids: empty });
    resting = ((data as string[] | null) ?? []).length;
  }
  const fresh = input.concepts.filter((c) => c.state === "new").length;
  return {
    concepts: input.concepts.length,
    // "ready" = today's plan would actually have stones (a concept with too few questions doesn't count)
    ready: plan(input, PREVIEW_CONDITION).length,
    toGenerate: empty.length - resting,
    minutesNeeded: minutesNeededPerDay(fresh, studyDate(new Date()), input.examDate),
    examDate: input.examDate,
  };
}

/** Plans for all five lever positions (the lever screen shows tasks appear as you drag). */
export async function previewPlans(me: Me): Promise<Stone[][]> {
  return (await previewWithNotes(me)).plans;
}

export type PlanNote = { subject: SubjectId; adjust: "harder" | "easier"; accuracy: number };

/** The five plans, plus which subjects got harder or easier from last week's accuracy (shown on the intro). */
export async function previewWithNotes(me: Me): Promise<{ plans: Stone[][]; notes: PlanNote[] }> {
  const input = await planInputs(me);
  if (!input) return { plans: [[], [], [], [], []], notes: [] };
  const subjects = [...new Set(input.concepts.map((c) => c.subject))];
  const notes = subjects.flatMap((subject): PlanNote[] => {
    const adjust = adjustFor(input.recent, subject);
    return adjust ? [{ subject, adjust, accuracy: input.recent[subject]!.accuracy }] : [];
  });
  return { plans: CONDITION_MINUTES.map((_, condition) => plan(input, condition)), notes };
}

/**
 * Save today's plan. Re-planning keeps the stones already done (and their ids) and fills the rest;
 * new stones get fresh ids so an old /lesson link never points at different content.
 */
export async function savePlan(me: Me, condition: number): Promise<Stone[] | null> {
  const input = await planInputs(me);
  if (!input) return null;
  const today = studyDate(new Date());
  const before = await getTodayPlan(me);
  const done = (before?.stones ?? []).filter((s) => s.status === "done");
  // a done stone = this stage of these concepts is finished today; don't plan it again
  const doneKeys = new Set(done.map((s) => `${s.stage}:${[...s.concept_ids].sort().join(",")}`));
  const capacity = Math.floor(CONDITION_MINUTES[condition] / 5);
  const stamp = Date.now().toString(36);
  const fresh = plan(input, condition)
    .filter((s) => !doneKeys.has(`${s.stage}:${[...s.concept_ids].sort().join(",")}`))
    .slice(0, Math.max(0, capacity - done.length))
    .map((s, i) => ({ ...s, id: `${today}-${stamp}-${i + 1}` }));
  const stones = [...done, ...fresh];
  const { error } = await me.supabase
    .from("daily_plans")
    .upsert({ user_id: me.userId, study_date: today, condition, minutes: CONDITION_MINUTES[condition], stones });
  return error ? null : stones;
}

export async function getTodayPlan(me: Me): Promise<{ condition: number; stones: Stone[] } | null> {
  const { data } = await me.supabase
    .from("daily_plans")
    .select("condition, stones")
    .eq("user_id", me.userId)
    .eq("study_date", studyDate(new Date()))
    .maybeSingle();
  return data ? { condition: data.condition, stones: data.stones as Stone[] } : null;
}

/** Subjects that have concepts I can see (mine or my group's) but that aren't in my exam — they never reach my path. */
export async function subjectsOutsideExam(me: Me): Promise<{ subject: SubjectId; concepts: number }[]> {
  const { data: exam } = await me.supabase.from("exams").select("id").eq("user_id", me.userId).maybeSingle();
  if (!exam) return [];
  const { data: subs } = await me.supabase.from("exam_subjects").select("subject").eq("exam_id", exam.id);
  const mine = new Set((subs ?? []).map((s) => s.subject as string));
  const { data } = await me.supabase.from("concepts").select("subject").limit(1000);
  const count = new Map<SubjectId, number>();
  for (const c of data ?? []) if (c.subject && !mine.has(c.subject)) count.set(c.subject as SubjectId, (count.get(c.subject as SubjectId) ?? 0) + 1);
  return [...count].map(([subject, concepts]) => ({ subject, concepts }));
}

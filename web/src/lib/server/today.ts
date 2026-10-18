import type { SupabaseClient } from "@supabase/supabase-js";
import { CONDITION_MINUTES, minutesNeededPerDay, planToday, type Stone } from "@/lib/planner";
import { studyDate, type SubjectId } from "@/lib/setup";

type Me = { supabase: SupabaseClient; userId: string };
const PAGE = 1000;

export type TodayStats = { concepts: number; ready: number; toGenerate: number; minutesNeeded: number; examDate: string | null };

/** Everything the planner needs, read with my session (RLS decides what I can see). */
async function planInputs(me: Me) {
  const { data: exam } = await me.supabase.from("exams").select("id, exam_date").eq("user_id", me.userId).maybeSingle();
  if (!exam) return null;
  const { data: subs } = await me.supabase.from("exam_subjects").select("subject").eq("exam_id", exam.id);
  const subjects = (subs ?? []).map((s) => s.subject as SubjectId);

  const { data: concepts } = await me.supabase
    .from("concepts")
    .select("id, subject, page, photo, created_at")
    .in("subject", subjects.length ? subjects : ["english", "korean_history", "social", "science"])
    .order("created_at")
    .limit(PAGE);
  const list = concepts ?? [];
  const ids = list.map((c) => c.id);

  const questions: { id: string; type: string; difficulty: number; concept_id: string }[] = [];
  for (let from = 0; ids.length; from += PAGE) {
    const { data } = await me.supabase
      .from("questions")
      .select("id, type, difficulty, concept_id")
      .eq("verified", true)
      .in("concept_id", ids)
      .range(from, from + PAGE - 1);
    questions.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  const { data: progress } = await me.supabase.from("concept_progress").select("concept_id, state").eq("user_id", me.userId);
  const state = new Map((progress ?? []).map((p) => [p.concept_id, p.state as "new" | "learning" | "known"]));

  const byConcept: Record<string, { id: string; type: string; difficulty: number }[]> = {};
  for (const q of questions) (byConcept[q.concept_id] ??= []).push({ id: q.id, type: q.type, difficulty: q.difficulty });

  return {
    examDate: exam.exam_date as string,
    concepts: list.map((c, i) => ({
      id: c.id,
      subject: c.subject as SubjectId,
      // material upload order, then page/photo inside it
      order: i * 1000 + (c.page ?? c.photo ?? 0),
      state: state.get(c.id) ?? ("new" as const),
    })),
    questions: byConcept,
  };
}

export async function todayStats(me: Me): Promise<TodayStats> {
  const input = await planInputs(me);
  if (!input) return { concepts: 0, ready: 0, toGenerate: 0, minutesNeeded: 0, examDate: null };
  const ready = input.concepts.filter((c) => input.questions[c.id]?.length).length;
  const fresh = input.concepts.filter((c) => c.state === "new").length;
  return {
    concepts: input.concepts.length,
    ready,
    toGenerate: input.concepts.length - ready,
    minutesNeeded: minutesNeededPerDay(fresh, studyDate(new Date()), input.examDate),
    examDate: input.examDate,
  };
}

/** Plans for all five lever positions (the lever screen shows tasks appear as you drag). */
export async function previewPlans(me: Me): Promise<Stone[][]> {
  const input = await planInputs(me);
  if (!input) return [[], [], [], [], []];
  const today = studyDate(new Date());
  return CONDITION_MINUTES.map((_, condition) => planToday({ ...input, today, examDate: input.examDate, condition }));
}

export async function savePlan(me: Me, condition: number): Promise<Stone[] | null> {
  const input = await planInputs(me);
  if (!input) return null;
  const today = studyDate(new Date());
  const stones = planToday({ ...input, today, examDate: input.examDate, condition });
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

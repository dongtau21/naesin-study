// Today's stepping-stone path, decided by rules (no AI): free, instant and predictable.
import { SUBJECTS, type SubjectId } from "./setup";

/** Lever positions 방전 · 피곤 · 보통 · 괜찮음 · 쌩쌩 → minutes. */
export const CONDITION_MINUTES = [15, 20, 30, 45, 60] as const;
export const CONDITION_NAMES = ["방전됐어요", "피곤해요", "보통이에요", "괜찮아요", "쌩쌩해요"] as const;
export const STONE_MINUTES = 5;
const MIN_Q = 5;
const MAX_Q = 8;
const FINISH_DAYS_BEFORE_EXAM = 14;
const CONCEPTS_PER_GROUP = 2;

/** warmup = a short review of due cards before the day's new work */
export type Stage = "warmup" | "understand" | "fill" | "practice";
export type Stone = {
  id: string;
  stage: Stage;
  subject: SubjectId;
  title: string;
  concept_ids: string[];
  question_ids: string[];
  status: "todo" | "done";
};
type Q = { id: string; type: string; difficulty: number };
export type PlanInput = {
  today: string;
  examDate: string;
  condition: number;
  concepts: { id: string; subject: SubjectId; order: number; state: "new" | "learning" | "known" }[];
  /** 내 상태 survey per subject: level 0–4 and target grade (1 = top). */
  levels?: Partial<Record<SubjectId, { level: number; target: number | null }>>;
  /** Verified questions only, by concept id. */
  questions: Record<string, Q[]>;
  /** 쌤 강조 (AI 선생님): these come right after what's in progress, with the hardest practice first. */
  emphasis?: string[];
  /** Review cards due today (막힘 first): a warm-up stone opens the day. */
  warmup?: string[];
  /** Last week's first-try accuracy per subject: 90%+ goes harder, 60% or less slows down. */
  recent?: Partial<Record<SubjectId, { accuracy: number; answered: number }>>;
};

// 15분 days keep every stone for new work
export const WARMUP_MIN_CAPACITY = 4;
const WARMUP_Q = 5;
const RECENT_MIN_ANSWERS = 10;

export type Adjust = "harder" | "easier" | null;
/** Difficulty follows how you're doing: 90%+ → harder, ≤60% → back up (needs 10 answers this week). */
export function adjustFor(recent: PlanInput["recent"], subject: SubjectId): Adjust {
  const r = recent?.[subject];
  if (!r || r.answered < RECENT_MIN_ANSWERS) return null;
  return r.accuracy >= 90 ? "harder" : r.accuracy <= 60 ? "easier" : null;
}

const DAY = 86_400_000;
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

/** New concepts to start today so the range is finished two weeks before the exam (or ASAP inside them). */
export function newConceptsPerDay(remaining: number, today: string, examDate: string): number {
  if (remaining <= 0 || days(today, examDate) < 0) return 0; // exam over: nothing to pace
  const toFinish = days(today, examDate) - FINISH_DAYS_BEFORE_EXAM + 1;
  const left = toFinish >= 1 ? toFinish : Math.max(1, days(today, examDate));
  return Math.ceil(remaining / left);
}

const STAGE_TYPES: Record<Exclude<Stage, "warmup">, (q: Q) => boolean> = {
  understand: (q) => (q.type === "ox" || q.type === "choice") && q.difficulty === 1,
  fill: (q) => q.type === "blank" || q.type === "ox" || q.type === "order" || q.type === "match",
  practice: (q) => q.difficulty >= 2 || q.type === "essay",
};
/** Early stages stay short so later, harder stages still have questions left. */
const STAGE_TARGET: Record<Exclude<Stage, "warmup">, number> = { understand: 5, fill: 6, practice: MAX_Q };
const STAGE_LABEL: Record<Stage, string> = { warmup: "워밍업 복습", understand: "이해하기", fill: "빈칸 채우기", practice: "실전" };

/** Up to 5 questions from due cards of one subject (the one with the most due), essays left out. */
function warmupStone(input: PlanInput): Stone | null {
  const subjectOf = new Map(input.concepts.map((c) => [c.id, c.subject]));
  const due = (input.warmup ?? []).filter((id) => subjectOf.has(id) && (input.questions[id]?.length ?? 0) > 0);
  if (!due.length) return null;
  const count = new Map<SubjectId, number>();
  for (const id of due) count.set(subjectOf.get(id)!, (count.get(subjectOf.get(id)!) ?? 0) + 1);
  const order = SUBJECTS.map((x) => x.id);
  const subject = [...count].sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]))[0][0];
  const ids = due.filter((id) => subjectOf.get(id) === subject);
  // one question per concept first (spread), then more from the same concepts
  const chosen: Q[] = [];
  const conceptIds: string[] = [];
  for (let round = 0; chosen.length < WARMUP_Q && round < 3; round++) {
    for (const id of ids) {
      if (chosen.length >= WARMUP_Q) break;
      const q = (input.questions[id] ?? []).filter((x) => x.type !== "essay" && !chosen.includes(x))[0];
      if (!q) continue;
      chosen.push(q);
      if (!conceptIds.includes(id)) conceptIds.push(id);
    }
  }
  if (chosen.length < 3) return null;
  return {
    id: `${input.today}-w`,
    stage: "warmup",
    subject,
    title: `${SUBJECTS.find((x) => x.id === subject)!.name} · 워밍업 복습`,
    concept_ids: conceptIds,
    question_ids: chosen.map((q) => q.id),
    status: "todo",
  };
}

export function planToday(input: PlanInput): Stone[] {
  const total = Math.max(1, Math.floor(CONDITION_MINUTES[Math.min(4, Math.max(0, input.condition))] / STONE_MINUTES));
  // a warm-up opens the day when there's room for it and new work too
  const warm = total >= WARMUP_MIN_CAPACITY ? warmupStone(input) : null;
  const capacity = total - (warm ? 1 : 0);
  const usable = input.concepts.filter((c) => c.state !== "known" && (input.questions[c.id]?.length ?? 0) > 0);
  if (usable.length === 0) return warm ? [warm] : [];

  // Per-subject queues: concepts in progress first, then new ones from the earliest page.
  const queues = new Map<SubjectId, typeof usable>();
  const marked = new Set(input.emphasis ?? []);
  const rank = (c: (typeof usable)[number]) => (c.state === "learning" ? 0 : marked.has(c.id) ? 1 : 2);
  for (const c of [...usable].sort((a, b) => rank(a) - rank(b) || a.order - b.order)) {
    queues.set(c.subject, [...(queues.get(c.subject) ?? []), c]);
  }
  // Spare time pulls the next concepts in (going ahead of pace is fine).
  const order = SUBJECTS.map((x) => x.id);
  const picks: (typeof usable)[] = [];
  while (picks.length < capacity && [...queues.values()].some((q) => q.length)) {
    // the subject with the most left goes next (ties: subject order)
    const subject = [...queues.entries()]
      .filter(([, q]) => q.length)
      .sort((a, b) => b[1].length - a[1].length || order.indexOf(a[0]) - order.indexOf(b[0]))[0][0];
    // struggling (≤60%): one concept at a time
    const group = queues.get(subject)!.splice(0, adjustFor(input.recent, subject) === "easier" ? 1 : CONCEPTS_PER_GROUP);
    picks.push(group);
  }

  const used = new Set<string>(warm?.question_ids ?? []);
  const stones: Stone[] = warm ? [warm] : [];
  const limit = total;
  for (const group of picks) {
    for (const stage of ["understand", "fill", "practice"] as const) {
      if (stones.length >= limit) break;
      // A learning-only group skips the introduction; so does a subject you said you're good at (3+),
      // and "자신 있어요" (4) goes straight to practice. Recent accuracy moves this: 90%+ skips the
      // introduction too, ≤60% always starts from it.
      const self = input.levels?.[group[0].subject];
      const adjust = adjustFor(input.recent, group[0].subject);
      const level = adjust === "harder" ? Math.max(3, self?.level ?? 2) : adjust === "easier" ? Math.min(2, self?.level ?? 2) : (self?.level ?? 2);
      if (stage === "understand" && adjust !== "easier" && (group.every((c) => c.state === "learning") || level >= 3)) continue;
      if (stage === "fill" && level >= 4) continue;
      const pool = group.flatMap((c) => (input.questions[c.id] ?? []).filter((q) => STAGE_TYPES[stage](q) && !used.has(q.id)));
      // Aiming for the top grades (1–2): the hardest practice questions first.
      if (stage === "practice" && ((self?.target != null && self.target <= 2) || adjust === "harder" || group.some((c) => marked.has(c.id)))) pool.sort((a, b) => b.difficulty - a.difficulty);
      const extra = group
        .flatMap((c) => (input.questions[c.id] ?? []).filter((q) => !used.has(q.id) && !pool.includes(q)))
        // borrow what later stages don't need first
        .sort((x, y) => Number(STAGE_TYPES.practice(x)) - Number(STAGE_TYPES.practice(y)));
      // Own kind first; borrow from other kinds only up to the minimum so later stages keep theirs.
      const own = pool.slice(0, STAGE_TARGET[stage]);
      const chosen = own.length >= MIN_Q ? own : [...own, ...extra.slice(0, MIN_Q - own.length)];
      if (chosen.length < MIN_Q) continue;
      chosen.forEach((q) => used.add(q.id));
      const subject = group[0].subject;
      const name = SUBJECTS.find((s) => s.id === subject)!.name;
      stones.push({
        id: `${input.today}-${stones.length + 1}`,
        stage,
        subject,
        title: `${name} · ${STAGE_LABEL[stage]}`,
        concept_ids: group.map((c) => c.id),
        question_ids: chosen.map((q) => q.id),
        status: "todo",
      });
    }
    if (stones.length >= limit) break;
  }
  return stones;
}

/** Minutes a day needed to finish the range on time ("범위 끝내려면 하루 40분 필요"). Each 2 new concepts ≈ 3 stones. */
export function minutesNeededPerDay(newConcepts: number, today: string, examDate: string): number {
  const perDay = newConceptsPerDay(newConcepts, today, examDate);
  return Math.ceil(perDay / CONCEPTS_PER_GROUP) * 3 * STONE_MINUTES;
}

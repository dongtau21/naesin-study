import type { Stage } from "./planner";

/** A question as the lesson screen gets it (answers included: grading happens on the phone, instantly). */
export type LessonQuestion = {
  id: string;
  concept_id: string;
  type: "ox" | "choice" | "blank" | "essay";
  prompt: string;
  choices: string[];
  answer: unknown;
  explanation: string;
  evidence: string;
  difficulty: number;
};

/** helped = the AI teacher was called on this question (→ 막힘 card) */
export type Attempt = { id: string; correct: boolean; ms: number; retry: boolean; given?: unknown; score?: number; helped?: boolean };

export function gradeObjective(q: { type: string; answer: unknown }, given: unknown): boolean {
  return given === q.answer;
}

/**
 * Duolingo-style queue: a wrong question comes back once at the end of the stone.
 * `retried` remembers which ones already came back.
 */
export function nextQueue(queue: string[], correct: boolean, retried: Set<string>): string[] {
  const [current, ...rest] = queue;
  if (correct || retried.has(current)) return rest;
  retried.add(current);
  return [...rest, current];
}

/** Accuracy counts first tries only; the streak counts consecutive right answers in order. */
export function lessonResult(attempts: Attempt[]) {
  const first = attempts.filter((a) => !a.retry);
  const right = first.filter((a) => a.correct).length;
  let streak = 0;
  let best = 0;
  for (const a of attempts) {
    streak = a.correct ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  return {
    accuracy: first.length ? Math.round((right / first.length) * 100) : 0,
    seconds: Math.round(attempts.reduce((s, a) => s + a.ms, 0) / 1000),
    bestStreak: best,
    wrongIds: [...new Set(first.filter((a) => !a.correct).map((a) => a.id))],
  };
}

/** After a stone: the concept is being learned; a practice stone at 80%+ means it's known. */
export function conceptStateAfter(stage: Stage, accuracy: number): "learning" | "known" {
  return stage === "practice" && accuracy >= 80 ? "known" : "learning";
}

const TYPE_LABEL: Record<string, string> = { ox: "O / X", choice: "골라요", blank: "빈칸 채우기", essay: "서술형" };
export function typeLabel(type: string) {
  return TYPE_LABEL[type] ?? "문제";
}

/** "The cat ___ on the mat." → ["The cat ", " on the mat."] */
export function fillBlank(prompt: string): [string, string] {
  const i = prompt.indexOf("___");
  return i < 0 ? [prompt, ""] : [prompt.slice(0, i), prompt.slice(i + 3)];
}

/** What the right answer looks like, for the red "정답" sheet. */
export function answerText(q: LessonQuestion): string {
  if (q.type === "ox") return q.answer ? "O" : "X";
  if (q.type === "choice" || q.type === "blank") return q.choices[q.answer as number] ?? "";
  const a = q.answer as { model?: string };
  return a?.model ?? "";
}

export const PRAISE = ["훌륭해요!", "정답이에요!", "완벽해요!", "좋아요!", "역시!"];

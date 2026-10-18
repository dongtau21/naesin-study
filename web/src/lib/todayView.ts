import type { homeMaterialState } from "./materials";
import { STONE_MINUTES, type Stage, type Stone } from "./planner";
import type { SubjectId } from "./setup";

export const STAGE_LABEL: Record<Stage, string> = { warmup: "워밍업 복습", understand: "개념 익히기", fill: "구멍 메우기", practice: "실전 문제" };

/** Face colour along the condition lever, 방전 → 쌩쌩. */
export const CONDITION_COLORS = ["#FF4B4B", "#FF9600", "#FFC800", "#9BD92F", "#58CC02"] as const;

type HomeMaterialState = ReturnType<typeof homeMaterialState>;
type Stats = { ready: number; toGenerate: number };
type Plan = { condition: number; stones: Stone[] } | null;

export type HomeState =
  | { kind: "noexam" }
  | { kind: "nomaterials" }
  | { kind: "path" }
  | { kind: "reading" }
  | { kind: "plan" }
  | { kind: "placement" }
  | { kind: "prepare"; left: number }
  | { kind: "noconcepts" };

/** What home should offer next. The path wins once today is planned; otherwise one next step at a time. */
export function homeState({
  hasExam,
  material,
  plan,
  stats,
  wantsCheck = false,
}: {
  hasExam: boolean;
  material: HomeMaterialState;
  plan: Plan;
  stats: Stats;
  /** chose 내 실력 확인 in the survey and hasn't done it yet */
  wantsCheck?: boolean;
}): HomeState {
  if (!hasExam) return { kind: "noexam" };
  if (material.kind === "none") return { kind: "nomaterials" };
  if (plan && plan.stones.length > 0) return { kind: "path" };
  if (material.kind === "reading") return { kind: "reading" };
  if (stats.ready > 0) return wantsCheck ? { kind: "placement" } : { kind: "plan" };
  if (stats.toGenerate > 0) return { kind: "prepare", left: stats.toGenerate };
  return { kind: "noconcepts" };
}

export function planMinutes(stones: Stone[]) {
  return stones.length * STONE_MINUTES;
}

/** The stone to do now: the first one not done (-1 when today is finished). */
export function currentStone(stones: Stone[]) {
  return stones.findIndex((s) => s.status !== "done");
}

/** Consecutive stones of one subject sit under one coloured banner. */
export function sections(stones: Stone[]) {
  const out: { subject: SubjectId; stones: { stone: Stone; index: number }[] }[] = [];
  stones.forEach((stone, index) => {
    const last = out[out.length - 1];
    if (last && last.subject === stone.subject) last.stones.push({ stone, index });
    else out.push({ subject: stone.subject, stones: [{ stone, index }] });
  });
  return out;
}

const OFFSETS = [0, 44, 66, 44, 0, -44, -66, -44];
/** Sideways shift (px) of the n-th stone, so the path winds like Duolingo's. */
export function pathOffset(n: number) {
  return OFFSETS[n % OFFSETS.length];
}

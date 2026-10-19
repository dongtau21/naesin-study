// The order a pack is studied in (docs/curriculum-v2.md) and how those steps group into 돌 on the home path.
// Shared by the session (runs the steps) and the home path (one stone per stage, done = reached its end).
import type { Pack } from "@/lib/packs";

export type QuizKey = "checks" | "practice1" | "practice2" | "practice3" | "deep" | "wrongs";
export type DrillKind = "type" | "order" | "scramble" | "restore" | "memorize" | "vocab";
export type StepDef =
  | { kind: "intro" }
  | { kind: "context" }
  | { kind: "lines"; from: number; to: number }
  | { kind: "keys" }
  | { kind: "mine" }
  | { kind: "quiz"; key: Exclude<QuizKey, "wrongs"> }
  | { kind: "cloze" }
  | { kind: "drill"; drill: DrillKind }
  | { kind: "explain"; index: number }
  | { kind: "reread" }
  | { kind: "deepCards" }
  | { kind: "wrongs" }
  | { kind: "report" }
  | { kind: "wrap" };

export const LINES_PER_STEP = 4;

/** One stone = one stage of the user's fixed order. */
export const STAGE_NAMES = ["개념 설명", "이해 확인", "암기", "서술형 설명", "실전 1단계", "실전 2단계", "실전 3단계", "회독·내신 심화", "오답·마무리"] as const;

function stageOf(s: StepDef): number {
  switch (s.kind) {
    case "intro":
    case "context":
    case "lines":
    case "keys":
    case "mine":
      return 0;
    case "cloze":
    case "drill":
      return 2;
    case "explain":
      return 3;
    case "quiz":
      return { checks: 1, practice1: 4, practice2: 5, practice3: 6, deep: 7 }[s.key];
    case "reread":
    case "deepCards":
      return 7;
    default:
      return 8;
  }
}

/** `mine`: the student added 내 자료 to this unit → one more step right after the key terms. */
export function packSteps(pack: Pick<Pack, "subject" | "lines" | "explain">, mine = false): StepDef[] {
  const s: StepDef[] = [{ kind: "intro" }, { kind: "context" }];
  for (let i = 0; i < pack.lines.length; i += LINES_PER_STEP) s.push({ kind: "lines", from: i, to: Math.min(pack.lines.length, i + LINES_PER_STEP) });
  s.push({ kind: "keys" });
  if (mine) s.push({ kind: "mine" });
  s.push({ kind: "quiz", key: "checks" });
  // 암기: 빈칸 직접 쓰기 → 순서 배열 (영어는 무조건 암기: 단어 철자 → 단어 배열 → 해석 보고 영어로 → 본문암기 5단계)
  s.push({ kind: "drill", drill: "type" }, { kind: "drill", drill: "order" });
  if (pack.subject === "english") s.push({ kind: "drill", drill: "vocab" }, { kind: "drill", drill: "scramble" }, { kind: "drill", drill: "restore" }, { kind: "drill", drill: "memorize" });
  pack.explain.forEach((_, index) => s.push({ kind: "explain", index }));
  s.push({ kind: "quiz", key: "practice1" }, { kind: "quiz", key: "practice2" }, { kind: "quiz", key: "practice3" }, { kind: "reread" }, { kind: "deepCards" }, { kind: "quiz", key: "deep" }, { kind: "wrongs" }, { kind: "report" }, { kind: "wrap" });
  return s;
}

/** Each stage's step range [from, to). Steps come out of packSteps already grouped by stage. */
export function packStages(steps: StepDef[]): { name: string; from: number; to: number }[] {
  return STAGE_NAMES.map((name, k) => {
    const idx = steps.flatMap((s, i) => (stageOf(s) === k ? [i] : []));
    return { name, from: idx[0], to: idx[idx.length - 1] + 1 };
  });
}

/** What this device remembers of a pack (localStorage `pack-session:<id>`). `max` = furthest step reached. */
export type PackProgress = { step: number; max?: number; done?: string };
export const packKey = (id: string) => `pack-session:${id}`;
export function readProgress(id: string): PackProgress | null {
  try {
    const raw = localStorage.getItem(packKey(id));
    return raw ? (JSON.parse(raw) as PackProgress) : null;
  } catch {
    return null;
  }
}

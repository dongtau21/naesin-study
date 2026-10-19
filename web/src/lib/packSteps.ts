// The order a pack is studied in (docs/curriculum-v2.md) and how those steps group into 돌 on the home path.
// Shared by the session (runs the steps) and the home path (one stone per stage, done = reached its end).
import type { Pack } from "@/lib/packs";

export type QuizKey = "checks" | "practice1" | "practice2" | "practice3" | "deep" | "wrongs";
export type DrillKind = "type" | "order" | "scramble" | "restore" | "memorize" | "vocab";
export type StepDef =
  | { kind: "intro" }
  | { kind: "context" }
  | { kind: "lines"; from: number; to: number; part: number; parts: number; label: string; n: number; total: number }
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
/** 개념 설명 is cut into stones of this many textbook pages, so it is learned a few pages at a time. */
export const PAGES_PER_PART = 3;

/** One stone = one stage of the user's fixed order. 개념 설명 may be several stones (see conceptParts). */
export const STAGE_NAMES = ["개념 설명", "이해 확인", "암기", "서술형 설명", "실전 1단계", "실전 2단계", "실전 3단계", "회독·내신 심화", "오답·마무리"] as const;

/**
 * Textbook lines (with page) are grouped PAGES_PER_PART pages per part; the summary lines without a page
 * become one last "핵심 정리" part. A pack with no page numbers stays one part.
 */
export function conceptParts(lines: { page?: number }[]): { from: number; to: number; label: string }[] {
  const parts: { from: number; to: number; label: string }[] = [];
  let i = 0;
  while (i < lines.length && lines[i].page != null) {
    const first = lines[i].page!;
    let j = i;
    while (j < lines.length && lines[j].page != null && lines[j].page! < first + PAGES_PER_PART) j++;
    const last = lines[j - 1].page!;
    parts.push({ from: i, to: j, label: first === last ? `${first}쪽` : `${first}~${last}쪽` });
    i = j;
  }
  if (i < lines.length) parts.push({ from: i, to: lines.length, label: parts.length ? "핵심 정리" : "" });
  return parts.length ? parts : [{ from: 0, to: 0, label: "" }];
}

/** Stage index of a step; the concept parts take indices 0..parts-1 and everything after shifts by parts-1. */
function stageOf(s: StepDef, parts: number): number {
  const after = parts - 1;
  switch (s.kind) {
    case "intro":
    case "context":
      return 0;
    case "lines":
      return s.part;
    case "keys":
    case "mine":
      return after;
    case "cloze":
    case "drill":
      return after + 2;
    case "explain":
      return after + 3;
    case "quiz":
      return after + { checks: 1, practice1: 4, practice2: 5, practice3: 6, deep: 7 }[s.key];
    case "reread":
    case "deepCards":
      return after + 7;
    default:
      return after + 8;
  }
}

/** `mine`: the student added 내 자료 to this unit → one more step right after the key terms. */
export function packSteps(pack: Pick<Pack, "subject" | "lines" | "explain">, mine = false): StepDef[] {
  const s: StepDef[] = [{ kind: "intro" }, { kind: "context" }];
  const parts = conceptParts(pack.lines);
  parts.forEach((p, part) => {
    const total = Math.ceil((p.to - p.from) / LINES_PER_STEP);
    for (let i = p.from, n = 1; i < p.to; i += LINES_PER_STEP, n++) s.push({ kind: "lines", from: i, to: Math.min(p.to, i + LINES_PER_STEP), part, parts: parts.length, label: p.label, n, total });
  });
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
/** `key` names a stage in a way that survives content edits (step numbers shift when lines are added). */
export function packStages(steps: StepDef[]): { name: string; key: string; from: number; to: number }[] {
  const parts = steps.find((s): s is Extract<StepDef, { kind: "lines" }> => s.kind === "lines")?.parts ?? 1;
  const labels = steps.flatMap((s) => (s.kind === "lines" && s.n === 1 ? [s.label] : []));
  const names = [...Array.from({ length: parts }, (_, k) => (parts > 1 ? `개념 ${k + 1} · ${labels[k]}` : STAGE_NAMES[0])), ...STAGE_NAMES.slice(1)];
  return names.map((name, k) => {
    const idx = steps.flatMap((s, i) => (stageOf(s, parts) === k ? [i] : []));
    return { name, key: k < parts && parts > 1 ? `개념:${labels[k]}` : name, from: idx[0], to: idx[idx.length - 1] + 1 };
  });
}

/** What this device remembers of a pack (localStorage `pack-session:<id>`). `max` = furthest step reached. */
export type PackProgress = { step: number; max?: number; done?: string; stages?: string[]; t?: number };
export const packKey = (id: string) => `pack-session:${id}`;
export function readProgress(id: string): PackProgress | null {
  try {
    const raw = localStorage.getItem(packKey(id));
    return raw ? (JSON.parse(raw) as PackProgress) : null;
  } catch {
    return null;
  }
}

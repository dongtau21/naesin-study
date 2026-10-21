// The order a pack is studied in (docs/curriculum-v2.md) and how those steps group into 돌 on the home path.
// Shared by the session (runs the steps) and the home path (one stone per stage, done = reached its end).
import type { Pack, PackQuestion } from "@/lib/packs";

/** `part2` = the 소단원 평가 right after 개념 part 2. */
export type QuizKey = "checks" | "practice1" | "practice2" | "practice3" | "deep" | "wrongs" | `part${number}`;
export type DrillKind = "type" | "order" | "scramble" | "restore" | "memorize" | "vocab";
export type StepDef =
  | { kind: "intro" }
  | { kind: "context" }
  | { kind: "lines"; from: number; to: number; part: number; parts: number; label: string; n: number; total: number }
  | { kind: "partQuiz"; part: number; parts: number; label: string }
  | { kind: "keys" }
  | { kind: "mine" }
  | { kind: "quiz"; key: "checks" | "practice1" | "practice2" | "practice3" | "deep" }
  | { kind: "cloze" }
  | { kind: "drill"; drill: DrillKind }
  | { kind: "explain"; index: number }
  | { kind: "reread" }
  | { kind: "deepCards" }
  | { kind: "wrongs" }
  | { kind: "report" }
  | { kind: "wrap" };

/** One saved answer in a pack: which list, which question, right or not, what was given. */
export type PackResult = { key: QuizKey; i: number; ok: boolean; given: string };

/**
 * 아직 못 고친 오답: 지난 회차에서 넘어온 것(left) + 이번 회차에 틀린 것, 다시 맞힌 건 빠진다.
 * 오답 노트 탭(서버)과 세션의 오답 단계가 같이 쓴다.
 */
export function openWrongs(s: { results?: PackResult[]; left?: PackResult[] } | null | undefined): PackResult[] {
  const open = new Map<string, PackResult>();
  for (const r of s?.left ?? []) open.set(`${r.key}:${r.i}`, r);
  for (const r of s?.results ?? []) {
    if (r.key === "wrongs") continue;
    if (r.ok) open.delete(`${r.key}:${r.i}`);
    else open.set(`${r.key}:${r.i}`, r);
  }
  return [...open.values()];
}

export const LINES_PER_STEP = 4;
/** 개념 설명 is cut into stones of this many textbook pages, so it is learned a few pages at a time. */
export const PAGES_PER_PART = 3;

/** One stone = one stage of the user's fixed order. 개념 설명 may be several stones (see conceptParts). */
export const STAGE_NAMES = ["개념 설명", "이해 확인", "암기", "서술형 설명", "실전 1단계", "실전 2단계", "실전 3단계", "회독·내신 심화", "오답·마무리"] as const;

/**
 * Textbook lines (with page) are grouped PAGES_PER_PART pages per part; the summary lines without a page
 * become one last "핵심 정리" part. A pack with no page numbers stays one part.
 */
export function conceptParts(lines: { page?: number; section?: string }[]): { from: number; to: number; label: string }[] {
  const parts: { from: number; to: number; label: string }[] = [];
  // 소단원이 적힌 팩(과학 등)은 소단원마다 한 돌
  if (lines.some((l) => l.section)) {
    for (let i = 0; i < lines.length; ) {
      let j = i + 1;
      while (j < lines.length && (lines[j].section ?? lines[i].section) === lines[i].section) j++;
      parts.push({ from: i, to: j, label: lines[i].section ?? "핵심 정리" });
      i = j;
    }
    return parts;
  }
  let i = 0;
  while (i < lines.length && lines[i].page != null) {
    const first = lines[i].page!;
    let j = i;
    while (j < lines.length && lines[j].page != null && lines[j].page! < first + PAGES_PER_PART) j++;
    // a stray page or two lines is not worth its own stone → joins the one before
    const prev = parts[parts.length - 1];
    const start = j - i < 3 && prev ? prev.from : i;
    if (start !== i) parts.pop();
    const head = lines[start].page!;
    const last = lines[j - 1].page!;
    // a far-off stray (단원 마무리 쪽) keeps the stone's own page range as its name
    const label = start !== i && last - head > PAGES_PER_PART ? prev.label : head === last ? `${head}쪽` : `${head}~${last}쪽`;
    parts.push({ from: start, to: j, label });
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
    case "partQuiz":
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
export function packSteps(pack: Pick<Pack, "subject" | "lines" | "explain"> & Partial<Pick<Pack, "cram" | "keys">>, mine = false): StepDef[] {
  if (pack.cram) return cramSteps(pack);
  const s: StepDef[] = [{ kind: "intro" }, { kind: "context" }];
  const parts = conceptParts(pack.lines);
  parts.forEach((p, part) => {
    const total = Math.ceil((p.to - p.from) / LINES_PER_STEP);
    for (let i = p.from, n = 1; i < p.to; i += LINES_PER_STEP, n++) s.push({ kind: "lines", from: i, to: Math.min(p.to, i + LINES_PER_STEP), part, parts: parts.length, label: p.label, n, total });
    // 몇 쪽 배우고 바로 그 쪽만 문제로 (자습서의 소단원 평가) — 감이 식기 전에
    if (parts.length > 1) s.push({ kind: "partQuiz", part, parts: parts.length, label: p.label });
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

/**
 * 내 돌다리. mix (팩 문제 모음) = 문제 → 오답 → 기록.
 * cram (벼락치기) = 원문 읽기(몇 쪽씩 + 바로 확인) → 핵심 → 확인 문제 → 빈칸 쓰기 → 순서 → (토씨까지면) 복원·본문암기 5단계 → 오답 → 기록.
 */
function cramSteps(pack: Pick<Pack, "lines"> & Partial<Pick<Pack, "cram" | "keys" | "subject">>): StepDef[] {
  const s: StepDef[] = [{ kind: "intro" }];
  if (pack.cram?.kind === "cram") {
    const parts = conceptParts(pack.lines);
    parts.forEach((p, part) => {
      const total = Math.ceil((p.to - p.from) / LINES_PER_STEP);
      for (let i = p.from, n = 1; i < p.to; i += LINES_PER_STEP, n++) s.push({ kind: "lines", from: i, to: Math.min(p.to, i + LINES_PER_STEP), part, parts: parts.length, label: p.label, n, total });
      if (parts.length > 1) s.push({ kind: "partQuiz", part, parts: parts.length, label: p.label });
    });
    if (pack.keys?.length) s.push({ kind: "keys" });
    s.push({ kind: "quiz", key: "checks" }, { kind: "drill", drill: "type" }, { kind: "drill", drill: "order" });
    if (pack.cram.verbatim) s.push({ kind: "drill", drill: "restore" }, { kind: "drill", drill: "memorize" });
  } else if (pack.cram?.kind === "review") {
    // 복습(기억 지키기·오늘 복습): 핵심 문장 다시 보기 → 가리고 고르기(+오답) → 빈칸 직접 쓰기
    const total = Math.ceil(pack.lines.length / LINES_PER_STEP);
    for (let i = 0, n = 1; i < pack.lines.length; i += LINES_PER_STEP, n++) s.push({ kind: "lines", from: i, to: Math.min(pack.lines.length, i + LINES_PER_STEP), part: 0, parts: 1, label: "핵심 문장", n, total });
    s.push({ kind: "quiz", key: "checks" });
    if (pack.lines.length) s.push({ kind: "drill", drill: "type" });
    // 3회독: 백지 복원 — 영어는 해석 보고 영어로, 다른 과목은 문장 순서 다시 세우기
    if (pack.lines.length && pack.cram.verbatim) s.push({ kind: "drill", drill: pack.subject === "english" ? "restore" : "order" });
  } else s.push({ kind: "quiz", key: "checks" });
  s.push({ kind: "wrongs" }, { kind: "report" }, { kind: "wrap" });
  return s;
}

const blanksOf = (cloze: string) => [...cloze.matchAll(/\[\[(.+?)\]\]/g)].map((m) => m[1]);
const words = (t: string) => t.replace(/\[\[|\]\]/g, "").split(/[^0-9A-Za-z가-힣]+/).filter((w) => w.length >= 3);
function hash(t: string) {
  let h = 7;
  for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/** Which concept part a question is about: the part whose blanks/words it shares most (too little → -1). */
function partOf(q: PackQuestion, parts: { from: number; to: number }[], lines: Pack["lines"]): number {
  const text = q.prompt + ("choices" in q ? q.choices.join(" ") : "") + ("explanation" in q ? q.explanation : "");
  const own = new Set(words(q.prompt));
  let best = -1,
    top = 0;
  parts.forEach((p, k) => {
    const part = lines.slice(p.from, p.to);
    let score = 0;
    for (const t of new Set(part.flatMap((l) => blanksOf(l.cloze)))) if (t.length >= 2 && text.includes(t)) score += 2;
    for (const w of new Set(part.flatMap((l) => words(l.text)))) if (own.has(w)) score += 1;
    if (score > top) [best, top] = [k, score];
  });
  return top >= 3 ? best : -1;
}

/**
 * The 개념 문장 a question is about (shares the most blanks/words with it), shown under the explanation so
 * every 해설 says *why* — not just the answer. Nothing close enough → null.
 */
export function reasonLine(q: PackQuestion, lines: Pack["lines"]) {
  const right = q.type === "ox" ? "" : q.type === "essay" ? q.model : (q.choices[q.answer] ?? "");
  const text = `${q.prompt} ${right} ${"explanation" in q ? q.explanation : ""}`;
  const own = new Set(words(text));
  let best: Pack["lines"][number] | null = null,
    top = 0;
  for (const l of lines) {
    let score = 0;
    for (const t of new Set(blanksOf(l.cloze))) if (t.length >= 2 && text.includes(t)) score += right && right.includes(t) ? 4 : 2;
    for (const w of new Set(words(l.text))) if (own.has(w)) score += 1;
    if (score > top) [best, top] = [l, score];
  }
  return top >= 4 ? best : null;
}

/**
 * 소단원 평가 for concept part k: the 이해 확인 questions about those pages, then 빈칸 객관식 made from the
 * part's own sentences (other blanks of the pack are the wrong choices). Same pack → same questions every time.
 */
export function partQuestions(pack: Pick<Pack, "lines" | "checks" | "practice1" | "practice2">, part: number): PackQuestion[] {
  const parts = conceptParts(pack.lines);
  const p = parts[part];
  if (!p) return [];
  // 문제집 문제 먼저 (이해 확인·실전 1·2단계 중 이 쪽 것) — 5지선다를 OX보다 앞에, 최대 10개
  const mine = [...pack.checks, ...pack.practice1, ...pack.practice2]
    .filter((q) => q.type !== "essay" && partOf(q, parts, pack.lines) === part)
    .sort((a, b) => Number(a.type === "ox") - Number(b.type === "ox"))
    .slice(0, 10);
  return [...mine, ...blankQuestions(pack.lines.slice(p.from, p.to), pack.lines, Math.max(4, 8 - mine.length))];
}

/**
 * 빈칸 객관식: 문장(lines)마다 빈칸 하나를 가리고, 다른 문장들(pool)의 빈칸 낱말을 오답 보기로.
 * 같은 문장이면 늘 같은 문제 (소단원 평가·기억 지키기·오늘 복습이 같이 씀).
 */
export function blankQuestions(lines: Pack["lines"], poolLines: Pack["lines"], want: number): PackQuestion[] {
  const pool = [...new Set(poolLines.flatMap((l) => blanksOf(l.cloze)))];
  const own = lines.filter((l) => blanksOf(l.cloze).length);
  const every = Math.max(1, Math.ceil(own.length / want));
  return own
    .filter((_, i) => i % every === 0)
    .slice(0, want)
    .flatMap((l): PackQuestion[] => {
      const bs = blanksOf(l.cloze);
      const h = hash(l.text);
      const answer = bs[h % bs.length];
      const num = /^\d/.test(answer);
      const wrong = pool.filter((b) => !bs.includes(b) && /^\d/.test(b) === num);
      if (wrong.length < 3) return [];
      const choices: string[] = [];
      for (let k = 0; choices.length < 3; k++) {
        const w = wrong[(h + k * 7919) % wrong.length];
        if (!choices.includes(w)) choices.push(w);
      }
      const at = h % 4;
      choices.splice(at, 0, answer);
      let used = false;
      const blanked = l.cloze.replace(/\[\[(.+?)\]\]/g, (_, w: string) => (w === answer && !used ? ((used = true), "(        )") : w));
      return [{ type: "blank", prompt: `빈칸에 들어갈 말은?${l.page ? ` (${l.page}쪽)` : ""}\n${blanked}`, choices, answer: at, explanation: l.text }];
    });
}

/** The textbook lines a stage covers (concept stones; other stages → none). */
export function stageLines(pack: Pick<Pack, "subject" | "lines" | "explain">, key: string): Pack["lines"] {
  const steps = packSteps(pack);
  const st = packStages(steps).find((s) => s.key === key);
  if (!st) return [];
  return steps.slice(st.from, st.to).flatMap((s) => (s.kind === "lines" ? pack.lines.slice(s.from, s.to) : []));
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

// 공부 팩: study material written ahead of time (by Claude, from the user's own textbooks and workbooks),
// one file per section = what school covers in about a day. Follows docs/curriculum-v2.md (the user's order)
// and docs/superpowers/specs/2026-10-19-study-packs-design.md. Files live in web/content/packs/<subject>/<id>.json.

export type PackSubject = "english" | "korean_history" | "social" | "science";

/** A question. choice/blank: answer = index of the right choice; ox: answer = true/false. */
export type PackQuestion =
  | { type: "ox"; prompt: string; answer: boolean; explanation: string; source?: string }
  | { type: "choice" | "blank"; prompt: string; choices: string[]; answer: number; explanation: string; source?: string }
  | { type: "essay"; prompt: string; rubric: { point: string; score: number }[]; model: string; source?: string };

/** One sentence (English) or one paragraph (other subjects) of the source, nothing left out. */
export type PackLine = {
  /** the source text exactly (English sentence / textbook paragraph) */
  text: string;
  /** English: Korean translation. Others: the explanation in plain words. */
  meaning: string;
  /** the same text with the words to memorize as [[word]] — 빈칸 and 회독 come from this */
  cloze: string;
  /** grammar, vocabulary, background, why it matters */
  notes?: string[];
  /** where schools like to ask it: 빈칸 · 서술형 · 문장삽입 · 순서 · 어법 · 요약 */
  exam?: string[];
  page?: number;
  /** 소단원 (교과서 쪽이 없는 과목): 개념 돌은 이걸로 끊는다 */
  section?: string;
  heading?: string;
};

export type Pack = {
  id: string;
  subject: PackSubject;
  /** e.g. "공통영어2 능률(오) Lesson 3" */
  book: string;
  title: string;
  /** order inside the book (school covers them in this order) */
  order: number;
  pages?: string;
  /** 앞뒤 사정: what happens before, why, and what follows, as a flow */
  context: { label: string; text: string }[];
  /** 개념 설명: every line of the source, explained */
  lines: PackLine[];
  /** words and grammar to know cold (English) / key terms (others) */
  keys: { term: string; meaning: string; example?: string }[];
  grammar?: { point: string; explain: string; examples: string[]; trap?: string }[];
  /** 이해 확인 */
  checks: PackQuestion[];
  /** 서술형 설명: explain in my own words; the AI looks for the missing points */
  explain: { prompt: string; points: string[] }[];
  /** 실전 1단계 (교과서형 기본) · 2단계 (내신 기출형) · 3단계 (심화·모의고사형 + 서술형) */
  practice1: PackQuestion[];
  practice2: PackQuestion[];
  practice3: PackQuestion[];
  /** 내신 심화: how teachers ask it, traps, formulas, then harder questions */
  deep: { patterns: string[]; traps: string[]; tips: string[]; questions: PackQuestion[] };
  /** 내 돌다리(AI가 만든 것): cram = 벼락치기 암기, mix = 팩 문제 모음. 없으면 보통 공부 팩 */
  cram?: { kind: "cram" | "mix" | "review"; goal: string; deadline?: string; verbatim?: boolean; essence?: boolean };
};

/** 내 자료: what a student added onto a unit (필기 사진·메모) + what the AI made from it. */
export type NoteStage = "checks" | "practice1" | "practice2" | "practice3" | "deep";
export type PackNote = { id: string; text: string; points: string[]; questions: PackQuestion[]; created_at: string; stage?: NoteStage };

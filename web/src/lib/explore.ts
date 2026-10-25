// 탐구 설계 (입시 센터 시안 v1 7번: 바이브온 탐구ON + 진학사 탐구 경쟁력 진단): 시작 3갈래(내 생기부 문장 · 직접 쓰기 · 과목 고르기) →
// 심화(더 깊게) / 다각화(다른 과목으로) → 주제 카드(방식 칩 · 계열 · 융합) → 목차 5단 · 이어갈 활동 · 흔한 정도(AI 추정) · 추천 도서.
// 저장한 주제는 prefs.scores.topics (비교용).

export const METHODS = ["문헌조사", "실험", "통계분석", "설문조사", "인터뷰", "기획", "창작", "정책제안"] as const;
export type Method = (typeof METHODS)[number];
export const COMMON = ["낮음", "보통", "높음"] as const;
export type Topic = {
  id: string;
  /** "자연 · 수학 × 생명과학" */
  field: string;
  title: string;
  methods: Method[];
  fusion: boolean;
  /** 흔한 정도 (AI 추정): 낮을수록 차별화 */
  common: (typeof COMMON)[number];
  commonWhy: string;
  toc: string[];
  next: string[];
  books: string[];
  why: string;
};

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const strs = (v: unknown, n: number, len: number) => (Array.isArray(v) ? v.map((x) => str(x, len)).filter(Boolean).slice(0, n) : []);

export function parseTopic(raw: unknown, i = 0): Topic | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = str(r.title, 120);
  if (!title) return null;
  return {
    id: str(r.id, 24) || `t${Date.now().toString(36)}${i}`,
    field: str(r.field, 60),
    title,
    methods: strs(r.methods, 3, 10).filter((m): m is Method => (METHODS as readonly string[]).includes(m)),
    fusion: r.fusion === true,
    common: (COMMON as readonly string[]).includes(r.common as string) ? (r.common as Topic["common"]) : "보통",
    commonWhy: str(r.commonWhy, 200),
    // AI가 "1. 동기"처럼 번호를 붙여 와도 화면이 번호를 붙이니 뗌
    toc: strs(r.toc, 6, 120).map((x) => x.replace(/^\d+\s*[.)]\s*/, "")),
    next: strs(r.next, 3, 160),
    books: strs(r.books, 3, 80),
    why: str(r.why, 300),
  };
}

export function parseTopics(raw: unknown): Topic[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.map((t, i) => parseTopic(t, i)).filter((t): t is Topic => !!t).slice(0, 20);
}

// 생기부 리포트 (입시 센터 시안 v3 섹션 6: 바이브온 생기부ON 중심 + 진학사 학생부 AI 진단).
// AI가 만든 걸 서버·화면 둘 다 이 모양으로 다듬어 쓴다 (prefs.scores.profile.report 에 저장, 파일 자체는 안 남김).

/** 육각형 6축 — 바이브온 생기부ON 그래프 그대로 */
export const SGB_AXES = ["성적", "전공", "출결", "리더십", "창체", "세특"] as const;
/** 역량별 평가 기준 — 바이브온 #4 (5개 대학 공동연구 학종 평가 요소) */
export const SGB_CRIT = ["기록 충실성", "학업역량", "진로역량", "공동체역량"] as const;
export const SGB_CRIT_LINE: Record<(typeof SGB_CRIT)[number], string> = {
  "기록 충실성": "참여한 활동이 개인 기록으로 얼마나 구체적으로 남았나",
  학업역량: "교과 성취 · 탐구력 · 자기주도 학습이 드러나는 기록",
  진로역량: "희망 진로와 이어지는 과목 선택 · 활동 · 탐구",
  공동체역량: "협업 · 나눔 · 리더십 · 성실성이 드러나는 기록",
};

export type SgbReport = {
  at: string;
  /** 진단에 쓴 것: 생기부 파일 / 직접 적은 활동 */
  from: "file" | "text";
  dream: string;
  /** "솔선수범하는 탐구열정" + "다재다능형" */
  type: { title: string; word: string };
  tags: string[];
  radar: { name: string; score: number }[];
  top: { name: string; desc: string }[];
  quotes: { tag: string; text: string }[];
  crit: { name: string; score: number; note: string }[];
  /** 학생부 AI 점수 (1000점 만점) */
  ai: number;
  feedback: string;
  fields: { name: string; fit: number; why: string }[];
  strengths: string[];
  gaps: string[];
  next: string[];
  books: string[];
  plans: { type: string; level: string; why: string }[];
  summary: string;
};

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const pct = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.max(0, Math.min(100, v))) : 0);
const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]).filter((x) => x && typeof x === "object") : []);
const strs = (v: unknown, n: number, len = 240) => (Array.isArray(v) ? v.map((x) => str(x, len)).filter(Boolean).slice(0, n) : []);

/** AI 답이든 저장된 값이든 같은 모양으로 (모자란 축·기준은 0점으로 채움). 쓸 게 없으면 null. */
export function parseSgb(raw: unknown): SgbReport | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const t = (r.type ?? {}) as Record<string, unknown>;
  const radarIn = arr(r.radar);
  const critIn = arr(r.crit);
  const summary = str(r.summary, 600);
  const report: SgbReport = {
    at: str(r.at, 30),
    from: r.from === "file" ? "file" : "text",
    dream: str(r.dream, 200),
    type: { title: str(t.title, 40), word: str(t.word, 20) },
    tags: strs(r.tags, 5, 16).map((x) => x.replace(/^#/, "")),
    radar: SGB_AXES.map((name) => ({ name, score: pct(radarIn.find((x) => x.name === name)?.score) })),
    top: arr(r.top).slice(0, 3).map((x) => ({ name: str(x.name, 30), desc: str(x.desc, 240) })).filter((x) => x.name),
    quotes: arr(r.quotes).slice(0, 6).map((x) => ({ tag: str(x.tag, 16), text: str(x.text, 240) })).filter((x) => x.text),
    crit: SGB_CRIT.map((name) => {
      const x = critIn.find((c) => c.name === name);
      return { name, score: pct(x?.score), note: str(x?.note, 200) };
    }),
    ai: typeof r.ai === "number" && Number.isFinite(r.ai) ? Math.round(Math.max(0, Math.min(1000, r.ai)) * 10) / 10 : 0,
    feedback: str(r.feedback, 500),
    fields: arr(r.fields).slice(0, 5).map((f) => ({ name: str(f.name, 40), fit: pct(f.fit), why: str(f.why, 240) })).filter((f) => f.name),
    strengths: strs(r.strengths, 4),
    gaps: strs(r.gaps, 4),
    next: strs(r.next, 6),
    books: strs(r.books, 3, 80),
    plans: arr(r.plans).slice(0, 3).map((p) => ({ type: str(p.type, 20), level: str(p.level, 10), why: str(p.why, 200) })).filter((p) => p.type),
    summary,
  };
  return report.type.title || summary ? report : null;
}

/** 육각형 꼭짓점 (중심 cx,cy · 반지름 r · 점수 0~100 → 좌표), 위에서 시계방향 */
export function hexPoints(scores: number[], cx: number, cy: number, r: number) {
  return scores
    .map((s, i) => {
      const a = ((-90 + i * 60) * Math.PI) / 180;
      const k = (r * s) / 100;
      return `${Math.round((cx + k * Math.cos(a)) * 10) / 10},${Math.round((cy + k * Math.sin(a)) * 10) / 10}`;
    })
    .join(" ");
}

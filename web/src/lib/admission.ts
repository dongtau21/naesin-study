// 입시 계산 (친구 요청 + 10-24 "대학어디가·대입닷컴·이대로·스카이트랙·바이브온 다 따라 하자").
// 규칙으로만 계산한다: 점수→백분위(정규분포), 5등급·9등급·성취도, 기말 필요 점수, 5등급↔9등급 대략 환산, 합격 가능성.
// 입결 숫자 자체는 공개 자료 검색(api/admission)으로, 여기는 그 숫자와 내 성적을 비교만 한다.

import { parseTopics, type Topic } from "./explore";
import { parseInterview, type Interview } from "./interview";
import { parseSgb, type SgbReport } from "./sgb";
import { GRADE_CUTS } from "./grade";

/** 9등급제 누적 비율 (4·11·23·40·60·77·89·96·100%) — 지금 대학 입결이 이 기준 */
export const GRADE9_CUTS = [0.04, 0.11, 0.23, 0.4, 0.6, 0.77, 0.89, 0.96, 1] as const;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** 표준정규 누적분포 (Abramowitz–Stegun 7.1.26, 오차 1e-7) */
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** 역함수 (Acklam) — p는 0~1 */
export function normInv(p: number): number {
  const q = Math.min(1 - 1e-12, Math.max(1e-12, p));
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (q < lo) {
    const r = Math.sqrt(-2 * Math.log(q));
    return (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1);
  }
  if (q > 1 - lo) {
    const r = Math.sqrt(-2 * Math.log(1 - q));
    return -(((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1);
  }
  const r = q - 0.5;
  const s = r * r;
  return ((((((a[0] * s + a[1]) * s + a[2]) * s + a[3]) * s + a[4]) * s + a[5]) * r) / (((((b[0] * s + b[1]) * s + b[2]) * s + b[3]) * s + b[4]) * s + 1);
}

/** 점수·평균·표준편차 → 위에서 몇 % (0~1). 표준편차가 없거나 이상하면 null */
export function topShare(score: number, mean: number, sd: number): number | null {
  if (![score, mean, sd].every(Number.isFinite) || sd <= 0) return null;
  return 1 - normCdf((score - mean) / sd);
}

export const grade5Of = (top: number) => GRADE_CUTS.findIndex((c) => top <= c + 1e-9) + 1;
export const grade9Of = (top: number) => GRADE9_CUTS.findIndex((c) => top <= c + 1e-9) + 1;

/** 성취도 (절대평가, 원점수): A 90 · B 80 · C 70 · D 60 · E */
export function achievementOf(score: number): "A" | "B" | "C" | "D" | "E" {
  return score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "E";
}

// 등급 칸의 가운데 (위에서 %)
const MID5 = [5, 22, 50, 78, 95];
const MID9 = [2, 7.5, 17, 31.5, 50, 68.5, 83, 92.5, 98];

function interp(x: number, xs: number[], ys: number[]): number {
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  const i = xs.findIndex((v, k) => x >= v && x <= xs[k + 1]);
  return ys[i] + ((x - xs[i]) / (xs[i + 1] - xs[i])) * (ys[i + 1] - ys[i]);
}

/** 5등급 평균 → 위에서 몇 % (대략, 등급 칸 가운데끼리 이어서) */
export const topPctOf5 = (avg5: number) => interp(avg5, [1, 2, 3, 4, 5], MID5);
/** 위에서 % → 9등급 평균 (대략) */
export const grade9AtPct = (pct: number) => interp(pct, MID9, [1, 2, 3, 4, 5, 6, 7, 8, 9]);

/**
 * 5등급 평균 → 9등급제로 치면 대략 몇 등급 (지금 대학 입결과 비교용).
 * 같은 백분위 자리라고 보고 바꾼다 — 5등급제 첫 세대라 진짜 입결이 어떻게 나올지는 아무도 모름.
 */
export function to9(avg5: number): number {
  return round2(grade9AtPct(topPctOf5(avg5)));
}
/** 9등급 → 5등급 (반대로) */
export function to5(avg9: number): number {
  return round2(interp(interp(avg9, [1, 2, 3, 4, 5, 6, 7, 8, 9], MID9), MID5, [1, 2, 3, 4, 5]));
}

export type Weights = { mid: number; final: number; perf: number };
export const DEFAULT_WEIGHTS: Weights = { mid: 35, final: 35, perf: 30 };

export type NeedInput = {
  /** 중간고사 원점수 */
  mid: number;
  /** 수행평가 (100점 만점으로 환산, 모르면 중간 점수와 같다고 봄) */
  perf?: number;
  weights?: Weights;
  /** 학교 평균·표준편차 (있으면 등급 목표, 없으면 성취도 A=90 목표) */
  mean?: number;
  sd?: number;
  /** 목표 등급 (5등급제) */
  target: number;
};
export type Need = { score: number | null; goal: number; basis: "grade" | "achievement"; possible: boolean; now: { top: number | null; grade5: number | null; grade9: number | null; ach: string } };

/** 기말에 몇 점 받아야 목표 등급(또는 성취도 A)이 되나. 학기 성적 = 가중 합, 평균·표준편차는 중간과 같다고 본다. */
export function neededFinal(x: NeedInput): Need {
  const w = x.weights ?? DEFAULT_WEIGHTS;
  const sum = w.mid + w.final + w.perf || 1;
  const wm = w.mid / sum;
  const wf = w.final / sum;
  const wp = w.perf / sum;
  const perf = x.perf ?? x.mid;
  const hasStats = typeof x.mean === "number" && typeof x.sd === "number" && x.sd > 0;
  const t = Math.max(1, Math.min(5, Math.round(x.target)));
  // 목표 등급 컷 바로 안쪽 = 위에서 (컷 비율) 자리의 점수
  const goal = hasStats ? x.mean! + normInv(1 - GRADE_CUTS[t - 1] + 1e-6) * x.sd! : 90;
  const top = hasStats ? topShare(x.mid, x.mean!, x.sd!) : null;
  const raw = wf > 0 ? (goal - x.mid * wm - perf * wp) / wf : null;
  const score = raw === null ? null : Math.max(0, Math.ceil(raw));
  return {
    score,
    goal: Math.round(goal * 10) / 10,
    basis: hasStats ? "grade" : "achievement",
    possible: score !== null && score <= 100,
    now: { top, grade5: top === null ? null : grade5Of(top), grade9: top === null ? null : grade9Of(top), ach: achievementOf(x.mid) },
  };
}

/** 판정 5단계 (10-25 사용자 고름: 시안 4 A "5단계 + %") — 바이브온·스나이퍼식 구간 */
export const FITS = ["안정", "적정", "소신", "도전", "위험"] as const;
export type Fit = (typeof FITS)[number];

/** 합격 가능성 % → 판정: 안정 ≥80 · 적정 60~80 · 소신 30~60 · 도전 10~30 · 위험 <10 */
export function fitByChance(chance: number): Fit {
  return chance >= 80 ? "안정" : chance >= 60 ? "적정" : chance >= 30 ? "소신" : chance >= 10 ? "도전" : "위험";
}

/** 판정마다 % 구간 (리포트 막대에 적는 글) */
export const FIT_RANGE: Record<Fit, string> = { 안정: "80% 이상", 적정: "60~80%", 소신: "30~60%", 도전: "10~30%", 위험: "10% 미만" };

/**
 * 내 9등급 환산 vs 입결(70% 컷, 9등급) → 5단계 판정 + 대략 합격 가능성 %.
 * 숫자가 작을수록 좋은 등급이라, 컷 − 나 가 클수록 여유.
 */
export function fitOf(my9: number, cut70: number): { fit: Fit; chance: number; gap: number } {
  const gap = round2(cut70 - my9);
  const chance = Math.round(Math.max(3, Math.min(97, 100 / (1 + Math.exp(-5 * (gap + 0.05))))));
  return { fit: fitByChance(chance), chance, gap };
}

/**
 * 정시: 내 국수탐 평균 백분위 vs 대학 백분위 컷 → 합격 가능성 % (백분위 2점 차이가 대략 표준편차 하나, 컷이 70% 컷이라 +0.5점 보정).
 * 진학사식 칸수(1~9칸)도 같이: 가능성 11%마다 한 칸.
 */
export function jeongsiFit(avg: number, cut: number): { fit: Fit; chance: number; kan: number } {
  const chance = Math.round(Math.max(3, Math.min(97, normCdf((avg - cut + 0.5) / 2) * 100)));
  return { fit: fitByChance(chance), chance, kan: Math.max(1, Math.min(9, Math.ceil(chance / 11.2))) };
}

/**
 * 5등급제 환산 입결(보수 s ~ 낙관 o, 50% 컷)과 내 5등급 평균 → 합격 가능성 (유니브클래스 인서울 자료집, 10-25).
 * 컷 = 두 값의 가운데, 폭 = 0.15 + 두 값 간격의 반 (간격이 넓을수록 환산 오차가 커서 판정을 덜 단정).
 * 50% 컷이라 컷과 같으면 50% 언저리.
 */
export function fit5(my: number, s: number, o: number): { fit: Fit; chance: number; gap: number } {
  const mid = (s + o) / 2;
  const sd = 0.15 + Math.abs(o - s) / 2;
  const chance = Math.round(Math.max(3, Math.min(97, normCdf((mid - my) / sd) * 100)));
  return { fit: fitByChance(chance), chance, gap: round2(mid - my) };
}

/** 관심 대학 하나의 판정: 5등급 환산값이 있으면 그걸로, 없으면 9등급 예상 70% 컷으로 */
export function likeFit(l: Scores["likes"][number], avg5: number | null): { fit: Fit; chance: number; gap: number } | null {
  if (!avg5) return null;
  if (typeof l.s5 === "number" && typeof l.o5 === "number") return fit5(avg5, l.s5, l.o5);
  if (!l.cut70) return null;
  const p = predict([{ year: l.year ?? "", cut50: null, cut70: l.cut70 }], to9(avg5));
  return p ? { fit: p.fit, chance: p.chance, gap: p.gap } : null;
}

/** 시안 v3 스펙트럼 (위험 빨강 → 안정 초록) */
export const FIT_COLOR: Record<Fit, string> = { 안정: "#14B89A", 적정: "#2F8CFF", 소신: "#F2B705", 도전: "#FF8A3D", 위험: "#F2546B" };

// ── 성적표 (계산기 화면이 저장하는 것: prefs.scores) ──
export type ScoreRow = { subject: string; units: number; rank?: number; students?: number; grade?: number; score?: number; mean?: number; sd?: number };
export type Term = { id: string; name: string; rows: ScoreRow[] };
/** 과목 하나의 이번 학기 시험 점수 (중간 · 기말 · 수행). subject = 앱 과목 id 또는 학교 과목 이름 */
export type MidScore = { subject: string; mid?: number; final?: number; perf?: number; mean?: number; sd?: number };

/** 중간 · 기말(· 수행)이 다 있으면 학기 점수와 그 자리 (평균·표준편차 있으면 5등급, 없으면 성취도) */
export function semesterOf(m: MidScore, w: Weights = DEFAULT_WEIGHTS): { score: number; grade5: number | null; ach: ReturnType<typeof achievementOf> } | null {
  if (typeof m.mid !== "number" || typeof m.final !== "number") return null;
  const sum = w.mid + w.final + w.perf || 1;
  const score = Math.round(((m.mid * w.mid + m.final * w.final + (m.perf ?? (m.mid + m.final) / 2) * w.perf) / sum) * 10) / 10;
  const top = typeof m.mean === "number" && m.sd ? topShare(score, m.mean, m.sd) : null;
  return { score, grade5: top === null ? null : grade5Of(top), ach: achievementOf(score) };
}
export type Scores = {
  terms: Term[];
  /** 기록 탭 '성적': 중간고사 점수 (과목 id → 점수) */
  mid: MidScore[];
  target: number;
  weights: Weights;
  /** 관심 대학 (대학 찾기에서 ☆) */
  likes: { univ: string; dept: string; type: string; cut70?: number; year?: string; /** 5등급 환산 50% 컷 보수·낙관 (인서울 자료집) */ s5?: number; o5?: number }[];
  /** 수시 6장으로 고른 관심 대학 ("대학|학과|전형") */
  six?: string[];
  /** 수시 진단에 쓰는 내 활동 (진로·동아리·세특 등) + 마지막 생기부 리포트 */
  profile?: { dream: string; acts: string; report?: SgbReport; /** 같은 학교·학년 친구에게 리포트 공개 (SQL 0028) */ share?: boolean };
  /** 면접 연습: 지원 대학·학과, 예상 질문, 연습 기록 (lib/interview) */
  interview?: Interview;
  /** 탐구 설계에서 ☆ 저장한 주제 (lib/explore) */
  topics?: Topic[];
};

export const EMPTY_SCORES: Scores = { terms: [{ id: "1-1", name: "1학년 1학기", rows: [] }], mid: [], target: 1, weights: DEFAULT_WEIGHTS, likes: [] };

const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

export function parseScores(raw: unknown): Scores | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const row = (x: Record<string, unknown>): ScoreRow => ({
    subject: str(x.subject, 20),
    units: num(x.units, 0, 10) ?? 0,
    rank: num(x.rank, 1, 2000),
    students: num(x.students, 1, 2000),
    grade: num(x.grade, 1, 9),
    score: num(x.score, 0, 100),
    mean: num(x.mean, 0, 100),
    sd: num(x.sd, 0.1, 60),
  });
  const terms = Array.isArray(r.terms)
    ? r.terms.slice(0, 8).map((t: Record<string, unknown>) => ({ id: str(t.id, 10), name: str(t.name, 20), rows: Array.isArray(t.rows) ? t.rows.slice(0, 20).map(row) : [] }))
    : EMPTY_SCORES.terms;
  const mid = Array.isArray(r.mid) ? r.mid.slice(0, 24).map((m: Record<string, unknown>) => ({ subject: str(m.subject, 30), mid: num(m.mid, 0, 100), final: num(m.final, 0, 100), perf: num(m.perf, 0, 100), mean: num(m.mean, 0, 100), sd: num(m.sd, 0.1, 60) })) : [];
  const w = (r.weights ?? {}) as Record<string, unknown>;
  const weights = { mid: num(w.mid, 0, 100) ?? DEFAULT_WEIGHTS.mid, final: num(w.final, 0, 100) ?? DEFAULT_WEIGHTS.final, perf: num(w.perf, 0, 100) ?? DEFAULT_WEIGHTS.perf };
  const likes = Array.isArray(r.likes)
    ? r.likes.slice(0, 30).map((l: Record<string, unknown>) => ({ univ: str(l.univ, 30), dept: str(l.dept, 40), type: str(l.type, 30), cut70: num(l.cut70, 1, 9), year: str(l.year, 10) || undefined, s5: num(l.s5, 1, 5), o5: num(l.o5, 1, 5) })).filter((l) => l.univ)
    : [];
  const p = r.profile as Record<string, unknown> | undefined;
  const six = Array.isArray(r.six) ? [...new Set(r.six.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 110)))].slice(0, 6) : undefined;
  const interview = parseInterview(r.interview);
  const topics = parseTopics(r.topics);
  return { terms: terms.length ? terms : EMPTY_SCORES.terms, mid, target: num(r.target, 1, 5) ?? 1, weights, likes, six, ...(interview ? { interview } : {}), ...(topics?.length ? { topics } : {}), profile: p ? { dream: str(p.dream, 200), acts: str(p.acts, 2000), report: parseSgb(p.report) ?? undefined, share: p.share === true || undefined } : undefined };
}

/** 학기 한 줄의 등급: 등급 칸 → 석차 → 점수·평균·표준편차 순서로 */
export function rowGrade(r: ScoreRow): number | null {
  if (r.grade) return Math.round(r.grade);
  if (r.rank && r.students && r.rank <= r.students) {
    const pct = r.rank / r.students;
    return GRADE_CUTS.findIndex((c) => pct <= c + 1e-9) + 1;
  }
  if (r.score !== undefined && r.mean !== undefined && r.sd) {
    const top = topShare(r.score, r.mean, r.sd);
    return top === null ? null : grade5Of(top);
  }
  return null;
}

/** 전 학기 단위수 가중 평균 + 학기별 + 과목 묶음(국영수사과 등)별 */
export function scoreReport(terms: Term[]): { all: number | null; byTerm: { id: string; name: string; avg: number | null; units: number }[]; byGroup: { name: string; avg: number | null }[] } {
  const avg = (rows: ScoreRow[]) => {
    const gs = rows.map((r) => ({ g: rowGrade(r), u: r.units || 1 })).filter((x): x is { g: number; u: number } => x.g !== null);
    const u = gs.reduce((n, x) => n + x.u, 0);
    return { avg: u ? round2(gs.reduce((n, x) => n + x.g * x.u, 0) / u) : null, units: u };
  };
  const allRows = terms.flatMap((t) => t.rows);
  const has = (r: ScoreRow, words: string[]) => words.some((w) => r.subject.includes(w));
  const KO = ["국어", "문학", "독서", "화법", "언어"];
  const EN = ["영어"];
  const MA = ["수학", "대수", "미적", "확률", "기하"];
  const SO = ["사회", "한국사", "역사", "지리", "윤리", "정치", "경제", "법"];
  const SC = ["과학", "물리", "화학", "생명", "지구"];
  const groups: { name: string; words: string[] }[] = [
    { name: "전 과목", words: [""] },
    { name: "국영수사과", words: [...KO, ...EN, ...MA, ...SO, ...SC] },
    { name: "국영수사", words: [...KO, ...EN, ...MA, ...SO] },
    { name: "국영수과", words: [...KO, ...EN, ...MA, ...SC] },
  ];
  return {
    all: avg(allRows).avg,
    byTerm: terms.map((t) => ({ id: t.id, name: t.name, ...avg(t.rows) })),
    byGroup: groups.map((g) => ({ name: g.name, avg: avg(allRows.filter((r) => has(r, g.words))).avg })),
  };
}

// ── 합격 예측 (업체들이 쓰는 방식 따라: 3개년 가중 평균 + 추세 → 내년 예상 컷, 50%→70% 간격으로 분포 폭) ──
export type YearCut = { year: string; cut50: number | null; cut70: number | null };
export type Prediction = { est: number; trend: number | null; sd: number; chance: number; fit: Fit; gap: number; years: number };

const yearNum = (y: string) => Number((y.match(/\d{4}/) ?? ["0"])[0]);

/**
 * 해마다 컷 → 내년 예상 70% 컷과 내 합격 가능성.
 *  - 예상 컷 = 최근 해부터 0.5·0.3·0.2 가중 평균 + (최근 추세 × 0.3, ±0.3까지)
 *  - 폭(표준편차) = 50%컷과 70%컷 사이 간격 ÷ 0.52 (정규분포에서 50→70% 거리), 없으면 0.25등급
 *  - 가능성 = Φ((예상 컷 − 내 등급) / 폭 + 0.25) — 70% 컷과 같으면 약 60%
 *  - fitByChance: 80% 이상 안정 · 60% 이상 적정 · 30% 이상 소신 · 10% 이상 도전 · 그 아래 위험
 */
export function predict(rows: YearCut[], my: number): Prediction | null {
  const ys = rows
    .map((r) => ({ y: yearNum(r.year), c70: r.cut70 ?? (r.cut50 !== null ? r.cut50 + 0.15 : null), c50: r.cut50 }))
    .filter((r): r is { y: number; c70: number; c50: number | null } => r.c70 !== null)
    .sort((a, b) => b.y - a.y)
    .slice(0, 3);
  if (!ys.length) return null;
  const w = [0.5, 0.3, 0.2].slice(0, ys.length);
  const wsum = w.reduce((a, x) => a + x, 0);
  let est = ys.reduce((a, r, i) => a + r.c70 * w[i], 0) / wsum;
  const trend = ys.length >= 2 && ys[0].y !== ys[1].y ? round2(ys[0].c70 - ys[1].c70) : null;
  if (trend !== null) est += Math.max(-0.3, Math.min(0.3, trend * 0.3));
  const gaps = ys.filter((r) => r.c50 !== null && r.c70 > r.c50).map((r) => r.c70 - r.c50!);
  const sd = gaps.length ? Math.max(0.12, gaps.reduce((a, x) => a + x, 0) / gaps.length / 0.52) : 0.25;
  const chance = Math.round(Math.max(3, Math.min(97, normCdf((est - my) / sd + 0.25) * 100)));
  return { est: round2(est), trend, sd: round2(sd), chance, fit: fitByChance(chance), gap: round2(est - my), years: ys.length };
}

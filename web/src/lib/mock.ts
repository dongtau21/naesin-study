// 모의고사 채점 (입시 센터 시안 v1 9 A · 진학사 성적 메뉴 + 커트패스): 시험(연도·월·학년) + 과목별 원점수 →
// 공개 등급컷(웹 검색, 출처)으로 등급 · 추정 백분위 → 저장해서 추이, 내신과 비교(수시 vs 정시), 다음 등급까지 몇 점.
// 계산은 전부 규칙으로 (등급컷만 AI가 웹에서 찾아 표로).

export const MOCK_MONTHS = [3, 6, 9, 10, 11] as const;
/** 상대평가 과목 기본 목록 (고1·고2 학평 기준). 영어 · 한국사는 절대평가 */
export const MOCK_SUBJECTS = ["국어", "수학", "영어", "한국사", "통합사회", "통합과학"] as const;
/** 절대평가 등급 하한 (1~8등급): 영어 90·80·…·20 (100점), 한국사 40·35·…·5 (50점) */
export const ABSOLUTE: Record<string, { max: number; cuts: number[] }> = { 영어: { max: 100, cuts: [90, 80, 70, 60, 50, 40, 30, 20] }, 한국사: { max: 50, cuts: [40, 35, 30, 25, 20, 15, 10, 5] } };

/** 9등급 누적 비율 (%): 1등급 4 · 2등급 11 · 3등급 23 · 4등급 40 · 5등급 60 · 6등급 77 · 7등급 89 · 8등급 96 */
const CUM = [0, 4, 11, 23, 40, 60, 77, 89, 96, 100];

/** 과목 하나의 등급컷: cuts[g-1] = g등급 최저 원점수 (1~8등급, 9등급은 나머지) */
export type MockCut = { name: string; max: number; cuts: number[]; src: number | null };
export type MockSubject = { name: string; raw: number; grade: number | null; pct: number | null };
export type MockExam = { id: string; year: number; month: number; level: number; subjects: MockSubject[]; at: string };

/** 절대평가(영어 · 한국사)면 고정 구간, 아니면 등급컷으로 */
export function gradeOf(name: string, raw: number, cut: MockCut | undefined): number | null {
  const abs = ABSOLUTE[name];
  const cuts = abs ? abs.cuts : cut?.cuts;
  if (!cuts || cuts.length < 8) return null;
  const g = cuts.findIndex((c) => raw >= c);
  return g < 0 ? 9 : g + 1;
}

/**
 * 추정 백분위: 그 등급 구간(누적 비율) 안에서 원점수 위치로 나눔. 상대평가만 (절대평가는 null).
 * 예: 2등급(상위 4~11%) 컷 85 · 1등급 컷 92, 원점수 88이면 상위 4 + 7×(92−88)/(92−85) = 8% → 백분위 92.
 */
export function pctOf(name: string, raw: number, cut: MockCut | undefined): number | null {
  if (ABSOLUTE[name] || !cut || cut.cuts.length < 8) return null;
  const g = gradeOf(name, raw, cut)!;
  const upper = g === 1 ? cut.max : cut.cuts[g - 2];
  const lower = g === 9 ? 0 : cut.cuts[g - 1];
  const span = Math.max(1, upper - lower);
  const top = CUM[g - 1] + (CUM[g] - CUM[g - 1]) * Math.min(1, Math.max(0, (upper - raw) / span));
  return Math.round(Math.max(0, Math.min(100, 100 - top)));
}

/** 다음 등급까지 몇 점 (1등급이거나 모르면 null) */
export function toNext(name: string, raw: number, cut: MockCut | undefined): number | null {
  const g = gradeOf(name, raw, cut);
  if (!g || g === 1) return null;
  const need = (ABSOLUTE[name]?.cuts ?? cut!.cuts)[g - 2];
  return Math.max(1, need - raw);
}

const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

/** AI가 찾은 등급컷 표 다듬기: 8개 다 있고 내려가는 순서일 때만 */
export function parseCuts(raw: unknown): MockCut[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x: Record<string, unknown>) => {
      const name = typeof x?.name === "string" ? x.name.trim().slice(0, 20) : "";
      const max = num(x?.max, 10, 200) ?? 100;
      const cuts = (Array.isArray(x?.cuts) ? x.cuts : []).map((c) => num(c, 0, max)).filter((c): c is number => c !== null).slice(0, 8);
      const ok = cuts.length === 8 && cuts.every((c, i) => i === 0 || c <= cuts[i - 1]);
      return ok && name ? { name, max, cuts, src: num(x?.src, 1, 30) } : null;
    })
    .filter((x): x is MockCut => !!x);
}

export function parseMocks(raw: unknown): MockExam[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .map((x: Record<string, unknown>) => {
      const year = num(x?.year, 2020, 2035);
      const month = num(x?.month, 1, 12);
      const level = num(x?.level, 1, 3);
      if (!year || !month || !level) return null;
      const subjects = (Array.isArray(x.subjects) ? x.subjects : [])
        .map((s: Record<string, unknown>) => (typeof s?.name === "string" && num(s?.raw, 0, 200) !== null ? { name: s.name.slice(0, 20), raw: s.raw as number, grade: num(s.grade, 1, 9), pct: num(s.pct, 0, 100) } : null))
        .filter((s): s is MockSubject => !!s)
        .slice(0, 10);
      return { id: typeof x.id === "string" ? x.id.slice(0, 20) : `${year}-${month}-${level}`, year, month, level, subjects, at: typeof x.at === "string" ? x.at.slice(0, 30) : "" };
    })
    .filter((x): x is MockExam => !!x)
    .slice(-24);
}

/** 상대평가 과목 백분위 평균 (국 · 수 · 탐구) — 정시 위치 */
export function mockAvgPct(m: MockExam): number | null {
  const p = m.subjects.filter((s) => s.pct !== null).map((s) => s.pct!);
  return p.length ? Math.round((p.reduce((a, b) => a + b, 0) / p.length) * 10) / 10 : null;
}

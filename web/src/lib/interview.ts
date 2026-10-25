// 면접 연습 (입시 센터 시안 8: 바이브온 면접ON + 진학사 AI 모의면접): 예상 질문(내 생기부 · 대학 공통 · 전공 · 선배 기출) →
// 말로 답하기(기기 음성 인식, 안 되면 글로) → AI 면접관 점수(내용 · 논리 · 전공 연결 · 말버릇) + 피드백 + 꼬리 질문.
// 질문과 연습 기록은 prefs.scores.interview 에 (기기를 바꿔도 그대로).

export const IQ_SOURCES = ["생기부", "대학 공통", "전공", "선배 기출"] as const;
export type IqSource = (typeof IQ_SOURCES)[number];
export type InterviewQ = { id: string; src: IqSource; q: string; why: string; follow: string[]; url?: string };
export type InterviewGrade = { content: number; logic: number; major: number; delivery: number; total: number; good: string; fix: string; better: string; follow: string };
export type InterviewLog = { id: string; total: number; at: string };
export type Interview = { target: string; qs: InterviewQ[]; log: InterviewLog[] };

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const score10 = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.max(0, Math.min(10, v))) : 0);

/** 저장된 값 · AI 답을 같은 모양으로 (질문 40개 · 기록 100개까지) */
export function parseInterview(raw: unknown): Interview | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const qs = (Array.isArray(r.qs) ? r.qs : [])
    .map((x: Record<string, unknown>, i): InterviewQ | null => {
      const q = str(x?.q, 300);
      if (!q) return null;
      const src = (IQ_SOURCES as readonly string[]).includes(x.src as string) ? (x.src as IqSource) : "대학 공통";
      const url = str(x.url, 500);
      return { id: str(x.id, 20) || `q${i}`, src, q, why: str(x.why, 200), follow: (Array.isArray(x.follow) ? x.follow : []).map((f) => str(f, 200)).filter(Boolean).slice(0, 2), ...(url.startsWith("http") ? { url } : {}) };
    })
    .filter((x): x is InterviewQ => !!x)
    .slice(0, 40);
  const log = (Array.isArray(r.log) ? r.log : [])
    .map((x: Record<string, unknown>) => ({ id: str(x?.id, 20), total: typeof x?.total === "number" ? Math.round(Math.max(0, Math.min(100, x.total))) : 0, at: str(x?.at, 30) }))
    .filter((x) => x.id && x.at)
    .slice(-100);
  return { target: str(r.target, 60), qs, log };
}

/** AI 면접관 답 → 점수 (총점은 네 항목 평균 × 10 으로 앱이 다시 계산) */
export function parseGrade(raw: unknown): InterviewGrade | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const content = score10(r.content);
  const logic = score10(r.logic);
  const major = score10(r.major);
  const delivery = score10(r.delivery);
  const good = str(r.good, 400);
  if (!good && !content) return null;
  return { content, logic, major, delivery, total: Math.round(((content + logic + major + delivery) / 4) * 10), good, fix: str(r.fix, 400), better: str(r.better, 600), follow: str(r.follow, 200) };
}

/** 말버릇 세기: "음 · 어 · 그 · 저 · 약간 · 막 · 이제 · 뭔가 · 진짜" (음성 인식이 일부 빼먹으니 대략) */
export function fillerCount(text: string): number {
  return (text.match(/(^|[\s,.])(음+|어+|으+음|그+|저+|약간|막|이제|뭔가|진짜|그러니까)(?=[\s,.]|$)/g) ?? []).length;
}

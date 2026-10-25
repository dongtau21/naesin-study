import type { ImportKind, ScoreImport } from "@/lib/scoreImport";
import { SUBJECTS } from "@/lib/setup";
import { CHAT_LADDER, generateJson, type AiFailure, type MediaPart } from "./gemini";

type Ai = { key: string; moreKeys?: string[]; model: string; fallback?: boolean };

const n = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const s = (v: unknown, len: number) => (typeof v === "string" ? v.trim().slice(0, len) : "");

/**
 * 성적 가져오기 (10-25 사용자: "리로스쿨 같은 학교 앱에 나온 성적으로 자동으로"): 성적 화면 캡처(또는 복사한 글) → 과목별 숫자.
 * 학기 성적표(총합) · 중간고사 · 기말고사를 AI가 구분하고, 화면에 있는 숫자만 (없으면 null). 학생이 미리보기에서 고쳐서 넣는다.
 */
export async function readScores(ai: Ai, input: { parts: MediaPart[]; text: string; hint: ImportKind | null }): Promise<{ ok: true; data: ScoreImport } | { ok: false; reason: AiFailure }> {
  const res = await generateJson<Record<string, unknown>>({
    ...ai,
    // 사진 한두 장 읽기: 빠른 모델부터 (3.8은 사진에 80초 넘게 붙잡은 적 있음, 10-25), 8초 말 없으면 다음 모델도 같이
    models: CHAT_LADDER,
    hedgeMs: 8000,
    hedgeMax: 3,
    thinking: "low",
    timeoutMs: 60_000,
    parts: input.parts,
    system: [
      "너는 한국 고등학교 성적 화면(리로스쿨 · 학교 앱 · 나이스 · 성적통지표 캡처나 복사한 글)을 읽어 표로 옮기는 도우미야.",
      "kind: 이게 무엇인지 — term(학기 성적표/학기 총합: 원점수·과목평균·표준편차·석차등급·성취도·수강자수가 같이 나옴), mid(1차 지필/중간고사 점수), final(2차 지필/기말고사 점수). 화면 제목·열 이름으로 판단해.",
      "year(학년 1~3), semester(학기 1~2): 화면에 나오면, 없으면 null.",
      `rows: 과목마다 {subject(화면의 과목 이름 그대로), subjectId(영어 계열이면 english, 한국사면 korean_history, 통합사회·사회면 social, 통합과학·과학이면 science, 그 밖은 null — 쓸 수 있는 id: ${SUBJECTS.map((x) => x.id).join(", ")}), units(단위수/학점), score(원점수 또는 그 시험 점수), mean(과목 평균), sd(표준편차), grade(석차등급 1~5 또는 1~9), rank(석차), students(수강자수), ach(성취도 A~E)}.`,
      "화면에 있는 숫자만 옮겨. 없는 칸은 null. 석차가 '12(3)/120'처럼 동석차가 있으면 rank=12, students=120. 점수가 '88.5/100' 이면 88.5.",
      "note: 학생에게 한 줄 (예: '1학년 1학기 성적표 9과목을 읽었어요'). '~요' 체.",
    ].join("\n"),
    prompt: `${input.hint ? `학생이 고른 종류: ${input.hint === "term" ? "학기 성적(총합)" : input.hint === "mid" ? "중간고사" : "기말고사"}\n` : ""}${input.parts.length ? `첨부: 성적 화면 ${input.parts.length}장` : ""}${input.text ? `\n복사한 글:\n${input.text}` : ""}`,
    schema: {
      type: "OBJECT",
      properties: {
        kind: { type: "STRING", enum: ["term", "mid", "final"] },
        year: { type: "INTEGER", nullable: true },
        semester: { type: "INTEGER", nullable: true },
        rows: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              subject: { type: "STRING" },
              subjectId: { type: "STRING", nullable: true },
              units: { type: "NUMBER", nullable: true },
              score: { type: "NUMBER", nullable: true },
              mean: { type: "NUMBER", nullable: true },
              sd: { type: "NUMBER", nullable: true },
              grade: { type: "INTEGER", nullable: true },
              rank: { type: "INTEGER", nullable: true },
              students: { type: "INTEGER", nullable: true },
              ach: { type: "STRING", nullable: true },
            },
            required: ["subject", "subjectId", "units", "score", "mean", "sd", "grade", "rank", "students", "ach"],
          },
        },
        note: { type: "STRING" },
      },
      required: ["kind", "rows", "note"],
    },
  });
  if (!res.ok) return res;
  const d = res.data;
  const ids: string[] = SUBJECTS.map((x) => x.id);
  const rows = (Array.isArray(d.rows) ? (d.rows as Record<string, unknown>[]) : [])
    .map((r) => ({
      subject: s(r.subject, 20),
      subjectId: typeof r.subjectId === "string" && ids.includes(r.subjectId) ? r.subjectId : null,
      units: n(r.units, 0, 10),
      score: n(r.score, 0, 100),
      mean: n(r.mean, 0, 100),
      sd: n(r.sd, 0.1, 60),
      grade: n(r.grade, 1, 9),
      rank: n(r.rank, 1, 2000),
      students: n(r.students, 1, 2000),
      ach: typeof r.ach === "string" && /^[A-E]$/.test(r.ach.trim()) ? r.ach.trim() : null,
    }))
    .filter((r) => r.subject)
    .slice(0, 20);
  const kind: ImportKind = d.kind === "mid" || d.kind === "final" ? d.kind : "term";
  return { ok: true, data: { kind, year: n(d.year, 1, 3), semester: n(d.semester, 1, 2), rows, note: s(d.note, 200) } };
}

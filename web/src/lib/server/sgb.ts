import { parseSgb, SGB_AXES, SGB_CRIT, type SgbReport } from "@/lib/sgb";
import { studyDate } from "@/lib/setup";
import { generateJson, type AiFailure, type MediaPart } from "./gemini";

type Ai = { key: string; moreKeys?: string[]; model: string; fallback?: boolean };

/**
 * 생기부 리포트 AI (입시 센터 → 생기부 리포트): 생기부 파일(PDF·사진) 또는 적은 활동 → SgbReport.
 * 서울 5개 대학 공동연구 학종 평가 요소로 읽고, 기록에 있는 것만 근거로 (없는 건 낮게).
 */
export async function sgbReport(ai: Ai, input: { dream: string; acts: string; avg5: number | null; parts: MediaPart[]; pdf: boolean }): Promise<{ ok: true; report: SgbReport } | { ok: false; reason: AiFailure }> {
  const { dream, acts, avg5, parts, pdf } = input;
  const res = await generateJson<Record<string, unknown>>({
    ...ai,
    thinking: "medium",
    timeoutMs: 100_000,
    parts,
    system: [
      "너는 한국 대입 학생부종합전형 평가 전문가야. 학생의 학교생활기록부(첨부 파일 또는 학생이 적은 활동)를 서울 주요 5개 대학 공동연구 학종 평가 요소(학업역량 · 진로역량 · 공동체역량)로 읽고 리포트를 써.",
      "기록에 실제로 있는 것만 근거로 써. 없는 활동·수상·숫자는 절대 지어내지 마. 기록이 적으면 점수도 낮게, 솔직하게. 학생 이름·학교 이름·주민번호 같은 개인정보는 리포트에 넣지 마.",
      "type: 생기부 유형 {title(유형을 꾸미는 말, 10~16자, 예: '솔선수범하는 탐구열정'), word(유형 이름, 예: '다재다능형' · '탐구몰입형' · '성실리더형')}. tags: 해시태그 4개(#빼고, 예: 성적우수).",
      `radar: 6축 ${SGB_AXES.join("·")} 각각 0~100 (성적=교과 성취, 전공=희망 진로와 이어짐, 출결=출결 성실, 리더십=임원·주도 경험, 창체=자율·동아리·진로활동, 세특=과목별 세부능력 특기사항의 깊이). 기록이 없는 축은 낮게.`,
      "top: 이 생기부에서 가장 높게 평가될 역량 3개 {name(예: 과학적 역량), desc(그 역량의 뜻 + 기록 근거, 2문장)}.",
      "quotes: 행동특성 및 종합의견·세특에서 인상적인 문장 3~5개 {tag(성실성과 규칙준수 / 협업소통과 나눔배려 / 리더십활동 / 탐구력 / 자기주도성 중 하나), text(기록 문장 그대로 짧게, 120자 이내)}. 파일이 없고 학생이 적은 글이면 학생 글에서.",
      `crit: ${SGB_CRIT.join("·")} 4개 각각 {name, score 0~100, note 한 줄 근거}.`,
      "ai: 학생부 AI 점수 0~1000 (crit 평균을 바탕으로, 기록 양과 깊이를 함께). feedback: AI 피드백 2~3문장 (어떤 전형이 맞는지 포함).",
      "fields: 어울리는 전공 계열/학과 3~5개 {name, fit 0~100, why}. strengths 2~4개, gaps 2~4개, next: 이번 학기 바로 할 구체 행동 4~6개(세특 탐구 주제 예시 포함), books: 진로 관련 실제 있는 책 3권('제목 - 저자'), plans: 유리한 전형 2~3개 {type, level(추천/가능/비추천), why}. summary: 유형 설명 2~3문장 (바이브온처럼 학생을 소개하듯).",
      "2028 대입(5등급제·통합형 수능)을 고려해. 모든 칸을 빠짐없이 채워 (gaps · next · plans 도). 한국어만 쓰고, 끝맺음은 전부 '~요' 체 (~습니다 금지).",
    ].join("\n"),
    prompt: `희망 진로: ${dream || "(아직 없음)"}\n내신 평균(5등급제): ${avg5 ?? "모름"}\n${parts.length ? `첨부: 학교생활기록부 ${parts.length === 1 && pdf ? "PDF" : `사진 ${parts.length}장`}` : "첨부 없음"}${acts ? `\n학생이 적은 활동:\n${acts}` : ""}`,
    schema: {
      type: "OBJECT",
      properties: {
        type: { type: "OBJECT", properties: { title: { type: "STRING" }, word: { type: "STRING" } }, required: ["title", "word"] },
        tags: { type: "ARRAY", items: { type: "STRING" } },
        radar: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING", enum: [...SGB_AXES] }, score: { type: "NUMBER" } }, required: ["name", "score"] } },
        top: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, desc: { type: "STRING" } }, required: ["name", "desc"] } },
        quotes: { type: "ARRAY", items: { type: "OBJECT", properties: { tag: { type: "STRING" }, text: { type: "STRING" } }, required: ["tag", "text"] } },
        crit: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING", enum: [...SGB_CRIT] }, score: { type: "NUMBER" }, note: { type: "STRING" } }, required: ["name", "score", "note"] } },
        ai: { type: "NUMBER" },
        feedback: { type: "STRING" },
        fields: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, fit: { type: "NUMBER" }, why: { type: "STRING" } }, required: ["name", "fit", "why"] } },
        strengths: { type: "ARRAY", items: { type: "STRING" } },
        gaps: { type: "ARRAY", items: { type: "STRING" } },
        next: { type: "ARRAY", items: { type: "STRING" } },
        books: { type: "ARRAY", items: { type: "STRING" } },
        plans: { type: "ARRAY", items: { type: "OBJECT", properties: { type: { type: "STRING" }, level: { type: "STRING" }, why: { type: "STRING" } }, required: ["type", "level", "why"] } },
        summary: { type: "STRING" },
      },
      required: ["type", "tags", "radar", "top", "quotes", "crit", "ai", "feedback", "fields", "strengths", "gaps", "next", "books", "plans", "summary"],
    },
  });
  if (!res.ok) return { ok: false, reason: res.reason };
  const report = parseSgb({ ...res.data, at: studyDate(new Date()), from: parts.length ? "file" : "text", dream });
  return report ? { ok: true, report } : { ok: false, reason: "failed" };
}

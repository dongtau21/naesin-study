import { COMMON, METHODS, parseTopic, type Topic } from "@/lib/explore";
import { CHAT_LADDER, generateJson, type AiFailure } from "./gemini";

type Ai = { key: string; moreKeys?: string[]; model: string; fallback?: boolean };

/**
 * 탐구 주제 6개: 시작점(생기부 문장 · 직접 쓴 글 · 과목) + 심화/다각화 + 희망 진로 → 주제 카드.
 * 고등학생이 학교에서 실제로 할 수 있는 규모로, 실험·통계는 쓸 수 있는 공개 자료까지 구체적으로.
 */
export async function makeTopics(ai: Ai, input: { from: string; seed: string; subject: string; mode: "deep" | "wide"; dream: string; method: string }): Promise<{ ok: true; topics: Topic[] } | { ok: false; reason: AiFailure }> {
  const res = await generateJson<{ topics?: Record<string, unknown>[] }>({
    ...ai,
    models: CHAT_LADDER,
    hedgeMs: 8000,
    hedgeMax: 3,
    thinking: "low",
    timeoutMs: 60_000,
    system: [
      "너는 한국 고등학생의 세특·탐구 보고서 주제를 설계해 주는 입시 컨설턴트야. 학생부종합전형에서 '전공 적합성 + 탐구 역량'이 드러나는 주제를 만든다.",
      "topics: 6개. 각 주제는 고등학생이 학교에서 2~4주 안에 실제로 할 수 있는 규모여야 해(대학 실험실·유료 데이터 X). 통계·실험이면 쓸 공개 자료(통계청 KOSIS, 공공데이터포털 등)나 준비물을 toc에 구체적으로.",
      "mode=deep(심화)이면 시작점과 같은 과목·개념을 한 단계 깊게(고2~고3 교과·대학 기초 개념 연결). mode=wide(다각화)이면 시작점 개념을 다른 과목과 융합(fusion=true).",
      `field: '계열 · 과목' 또는 '계열 · 과목 × 과목'(예: '자연 · 수학 × 생명과학'). methods: ${METHODS.join("/")} 중 1~2개(학생이 고른 방식이 있으면 그걸 꼭 포함). title: 보고서 제목처럼 구체적으로(30~45자).`,
      `common: ${COMMON.join("/")} — 학생부에서 이 주제가 얼마나 흔한지 네 판단(흔하면 차별화가 약함). commonWhy: 그렇게 본 이유 한 줄 + 흔하면 어떻게 비틀지.`,
      "toc: 보고서 목차 5단(동기 → 이론 → 방법 → 결과·분석 → 결론·한계). next: 이 탐구 뒤에 이어갈 활동 2개(심화 독서·다음 탐구·발표 등). books: 실제로 있는 책 2권('제목 - 저자', 모르면 비워). why: 희망 진로와 어떻게 이어지는지 한두 문장.",
      "생기부 문장을 시작점으로 받았으면 그 활동에서 자연스럽게 이어지는 주제여야 해. '~요' 체.",
    ].join("\n"),
    prompt: `시작점(${input.from}): ${input.seed || "(없음)"}\n과목: ${input.subject || "(시작점에서 판단)"}\n방향: ${input.mode === "deep" ? "심화 — 더 깊게" : "다각화 — 다른 과목으로 융합"}\n원하는 방식: ${input.method || "상관없음"}\n희망 진로: ${input.dream || "모름"}`,
    schema: {
      type: "OBJECT",
      properties: {
        topics: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              field: { type: "STRING" },
              title: { type: "STRING" },
              methods: { type: "ARRAY", items: { type: "STRING", enum: [...METHODS] } },
              fusion: { type: "BOOLEAN" },
              common: { type: "STRING", enum: [...COMMON] },
              commonWhy: { type: "STRING" },
              toc: { type: "ARRAY", items: { type: "STRING" } },
              next: { type: "ARRAY", items: { type: "STRING" } },
              books: { type: "ARRAY", items: { type: "STRING" } },
              why: { type: "STRING" },
            },
            required: ["field", "title", "methods", "fusion", "common", "commonWhy", "toc", "next", "books", "why"],
          },
        },
      },
      required: ["topics"],
    },
  });
  if (!res.ok) return res;
  const stamp = Date.now().toString(36);
  const topics = (res.data.topics ?? []).map((t, i) => parseTopic({ ...t, id: `${stamp}${i}` }, i)).filter((t): t is Topic => !!t).slice(0, 8);
  return topics.length ? { ok: true, topics } : { ok: false, reason: "failed" };
}

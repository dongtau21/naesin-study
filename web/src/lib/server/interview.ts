import { IQ_SOURCES, parseGrade, type InterviewGrade, type InterviewQ } from "@/lib/interview";
import type { SgbReport } from "@/lib/sgb";
import { CHAT_LADDER, generateJson, type AiFailure } from "./gemini";
import { pageText, webSearch } from "./search";

type Ai = { key: string; moreKeys?: string[]; model: string; fallback?: boolean };

/** 생기부 리포트 → 질문 만들 때 넣을 짧은 글 (원문 생기부는 저장 안 함 — 리포트 요약만) */
function sgbBrief(r: SgbReport | null | undefined, acts: string) {
  if (!r) return acts ? `학생이 적은 활동:\n${acts.slice(0, 2000)}` : "(생기부 리포트 없음)";
  return [
    `생기부 유형: ${r.type.title} ${r.type.word} (${r.tags.map((t) => `#${t}`).join(" ")})`,
    `요약: ${r.summary}`,
    `주요 역량: ${r.top.map((t) => `${t.name} — ${t.desc}`).join(" / ")}`,
    `행동특성 인용: ${r.quotes.map((q) => `[${q.tag}] ${q.text}`).join(" / ")}`,
    `보완점: ${r.gaps.join(" / ")}`,
    acts ? `학생이 적은 활동: ${acts.slice(0, 1200)}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * 예상 질문 만들기: 지원 대학·학과 + 생기부 리포트 → 생기부 기반 · 대학 공통(인성·지원 동기) · 전공 질문, 각각 출제 의도와 꼬리 질문 2개.
 * withSeniors면 웹에서 그 대학 면접 후기를 찾아 '선배 기출'(실제 나온 질문, 출처 링크)도.
 */
export async function makeQuestions(ai: Ai, input: { target: string; report: SgbReport | null; acts: string; dream: string; withSeniors: boolean }): Promise<{ ok: true; qs: InterviewQ[] } | { ok: false; reason: AiFailure }> {
  let seniors = "";
  let urls: string[] = [];
  if (input.withSeniors && input.target) {
    const hits = (await webSearch(`${input.target} 면접 기출 질문 후기`, 6).catch(() => [])).slice(0, 4);
    const bodies = await Promise.all(hits.map((h) => pageText(h.url, 3000).catch(() => "")));
    urls = hits.map((h) => h.url);
    seniors = hits.map((h, i) => `[${i + 1}] ${h.title}\n${h.snippet}\n${bodies[i] ?? ""}`).join("\n\n").slice(0, 12000);
  }
  const res = await generateJson<{ qs?: { src?: string; q?: string; why?: string; follow?: string[]; ref?: number }[] }>({
    ...ai,
    models: CHAT_LADDER,
    hedgeMs: 8000,
    hedgeMax: 3,
    thinking: "low",
    timeoutMs: 60_000,
    system: [
      "너는 한국 대학 학생부종합전형 면접관이야. 학생의 생기부 요약과 지원 대학·학과로 실제 면접에서 나올 질문을 만든다.",
      "qs: 12~16개. src는 '생기부'(학생 기록의 특정 활동·문장을 콕 집어 묻는 확인 질문, 6개 이상) · '대학 공통'(지원 동기·인성·협업·성장 경험) · '전공'(학과 기초 개념·시사, 고교 수준에서 답할 수 있게) 중 하나.",
      "선배 기출 자료가 주어지면 거기서 실제로 나왔다고 적힌 질문만 src='선배 기출', ref = 자료 번호 로 3~6개 더 (자료에 없는 질문 지어내지 마).",
      "q: 면접관이 실제로 말하듯 한 문장(존댓말). why: 이 질문으로 무엇을 보려는지 한 줄. follow: 꼬리 질문 2개.",
      "생기부에 없는 활동을 있다고 가정하지 마.",
    ].join("\n"),
    prompt: `지원: ${input.target || "(아직 안 정함 — 희망 진로 기준으로)"}\n희망 진로: ${input.dream || "모름"}\n\n${sgbBrief(input.report, input.acts)}${seniors ? `\n\n선배 기출 자료:\n${seniors}` : ""}`,
    schema: {
      type: "OBJECT",
      properties: {
        qs: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: { src: { type: "STRING", enum: [...IQ_SOURCES] }, q: { type: "STRING" }, why: { type: "STRING" }, follow: { type: "ARRAY", items: { type: "STRING" } }, ref: { type: "INTEGER", nullable: true } },
            required: ["src", "q", "why", "follow"],
          },
        },
      },
      required: ["qs"],
    },
  });
  if (!res.ok) return res;
  const stamp = Date.now().toString(36);
  const qs = (res.data.qs ?? [])
    .map((x, i): InterviewQ | null => {
      const q = (x.q ?? "").trim().slice(0, 300);
      if (!q) return null;
      const src = (IQ_SOURCES as readonly string[]).includes(x.src ?? "") ? (x.src as InterviewQ["src"]) : "대학 공통";
      const url = src === "선배 기출" && x.ref && urls[x.ref - 1] ? urls[x.ref - 1] : undefined;
      if (src === "선배 기출" && !url) return null;
      return { id: `${stamp}-${i}`, src, q, why: (x.why ?? "").slice(0, 200), follow: (x.follow ?? []).map((f) => f.slice(0, 200)).slice(0, 2), ...(url ? { url } : {}) };
    })
    .filter((x): x is InterviewQ => !!x)
    .slice(0, 24);
  return { ok: true, qs };
}

/**
 * AI 면접관: 질문 + 내 답(음성 인식 글) + 걸린 시간 · 말버릇 수 → 내용 · 논리 · 전공 연결 · 말버릇(각 0~10) + 잘한 점 · 고칠 점 · 더 좋은 답 · 꼬리 질문.
 */
export async function gradeAnswer(ai: Ai, input: { target: string; q: string; why: string; answer: string; seconds: number; fillers: number; brief: string }): Promise<{ ok: true; grade: InterviewGrade } | { ok: false; reason: AiFailure }> {
  const res = await generateJson<Record<string, unknown>>({
    ...ai,
    models: CHAT_LADDER,
    hedgeMs: 6000,
    hedgeMax: 3,
    thinking: "low",
    timeoutMs: 45_000,
    system: [
      "너는 한국 대학 학생부종합전형 면접관이야. 학생의 답을 공정하고 구체적으로 채점해.",
      "content(내용: 질문에 맞게 답했나 · 구체적 경험·근거가 있나) · logic(논리: 두괄식·결론→이유→사례 순서·흐름) · major(전공 연결: 지원 학과와 이어지나) · delivery(전달: 말버릇 · 길이 · 문장 끝맺음) 각 0~10 정수.",
      "답이 1분 30초 기준보다 너무 짧거나(20초 미만) 길면(2분 넘음) delivery를 깎아. 말버릇 수가 5개 넘으면 delivery 6 이하.",
      "good: 잘한 점 한두 문장. fix: 가장 먼저 고칠 점 한두 문장(구체적으로 — 예: 숫자로 말하기). better: 이 학생 경험 그대로 더 좋은 답 예시(존댓말, 4~6문장). follow: 이 답을 듣고 면접관이 이어서 물을 꼬리 질문 하나.",
      "학생 답이 음성 인식이라 띄어쓰기·맞춤법이 틀릴 수 있으니 그건 깎지 마. 반말 말고 '~요' 체.",
    ].join("\n"),
    prompt: `지원: ${input.target || "모름"}\n질문: ${input.q}\n출제 의도: ${input.why}\n걸린 시간: ${input.seconds}초 · 말버릇(음·어·그…) ${input.fillers}번\n\n학생 답:\n${input.answer.slice(0, 3000)}\n\n학생 생기부 요약:\n${input.brief.slice(0, 3000)}`,
    schema: {
      type: "OBJECT",
      properties: {
        content: { type: "INTEGER" },
        logic: { type: "INTEGER" },
        major: { type: "INTEGER" },
        delivery: { type: "INTEGER" },
        good: { type: "STRING" },
        fix: { type: "STRING" },
        better: { type: "STRING" },
        follow: { type: "STRING" },
      },
      required: ["content", "logic", "major", "delivery", "good", "fix", "better", "follow"],
    },
  });
  if (!res.ok) return res;
  const grade = parseGrade(res.data);
  return grade ? { ok: true, grade } : { ok: false, reason: "failed" };
}

export { sgbBrief };

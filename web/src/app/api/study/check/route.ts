import { loadMyKey } from "@/lib/server/aiKey";
import { generateJson, MODEL_LITE } from "@/lib/server/gemini";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 45;

const SCHEMA = {
  type: "object",
  properties: {
    met: { type: "array", items: { type: "boolean" } },
    feedback: { type: "string" },
  },
  required: ["met", "feedback"],
};

/**
 * 공부 팩의 서술형 설명 · 서술형 문제 · 백지 인출: which of the expected points did the student's answer really cover?
 * The points come from the pack (written ahead of time), so the AI only judges — it never decides what's right.
 */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { prompt?: unknown; points?: unknown; answer?: unknown; model?: unknown };
  const prompt = typeof b.prompt === "string" ? b.prompt.slice(0, 1500) : "";
  const answer = typeof b.answer === "string" ? b.answer.trim().slice(0, 2000) : "";
  const points = Array.isArray(b.points) ? b.points.filter((p): p is string => typeof p === "string").slice(0, 15).map((p) => p.slice(0, 300)) : [];
  const model = typeof b.model === "string" ? b.model.slice(0, 1500) : "";
  if (!answer || !points.length) return json({ ok: false, reason: "invalid" }, 400);

  const res = await generateJson<{ met?: boolean[]; feedback?: string }>({
    key: (await loadMyKey(me.supabase, me.userId)) ?? "",
    model: MODEL_LITE,
    pool: "chat",
    system:
      "너는 한국 고등학교 내신 선생님이야. 학생 답이 채점 요소 각각을 '뜻이 맞게' 담고 있는지 판정해. 표현이 달라도 뜻이 같으면 true, " +
      "단어만 쓰고 내용이 틀렸거나 빠졌으면 false. 영어 영작 문제는 철자·어법이 틀리면 그 요소는 false. met 배열은 채점 요소와 같은 순서·같은 개수. " +
      "feedback은 반말 1~2문장: 잘한 점 하나 + 빠진 것 중 가장 중요한 하나를 콕 집어서.",
    prompt: `문제: ${prompt}\n\n채점 요소:\n${points.map((p, i) => `${i + 1}. ${p}`).join("\n")}${model ? `\n\n모범 답안: ${model}` : ""}\n\n학생 답:\n${answer}`,
    schema: SCHEMA,
  });
  if (!res.ok) return json({ ok: false, reason: res.reason });
  const met = points.map((_, i) => res.data.met?.[i] === true);
  return json({ ok: true, met, feedback: String(res.data.feedback ?? "").slice(0, 400) });
}

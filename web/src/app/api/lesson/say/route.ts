import { loadMyKey } from "@/lib/server/aiKey";
import { generateJson, MODEL_LITE } from "@/lib/server/gemini";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 30;

const SCHEMA = {
  type: "object",
  properties: { good: { type: "boolean" }, feedback: { type: "string" } },
  required: ["good", "feedback"],
};

/** "내 말로 설명해봐": is the student's own explanation right? What's missing? (Not scored; a quick nudge.) */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { conceptId?: unknown; text?: unknown };
  const text = typeof b.text === "string" ? b.text.trim().slice(0, 400) : "";
  if (typeof b.conceptId !== "string" || !text) return json({ ok: false, reason: "invalid" }, 400);
  const { data: c } = await me.supabase.from("concepts").select("name, summary").eq("id", b.conceptId).maybeSingle();
  if (!c) return json({ ok: false, reason: "notfound" });
  const key = (await loadMyKey(me.supabase, me.userId)) ?? "";
  const res = await generateJson<{ good?: boolean; feedback?: string }>({
    key,
    model: MODEL_LITE,
    pool: "chat",
    system:
      "너는 고등학생의 공부 친구야. 학생이 개념을 자기 말로 설명했어. 맞으면 good=true, 핵심이 틀렸거나 빠졌으면 false. " +
      "feedback은 반말 1~2문장: 잘한 점 하나 + 빠진 핵심 하나(있으면). 정답을 길게 다시 설명하지 마.",
    prompt: `개념: ${c.name}\n교과서 요약: ${c.summary}\n학생 설명: ${text}`,
    schema: SCHEMA,
  });
  if (!res.ok) return json({ ok: false, reason: res.reason });
  return json({ ok: true, good: res.data.good !== false, feedback: String(res.data.feedback ?? "").slice(0, 300) || "좋아!" });
}

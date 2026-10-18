import { loadMyKey } from "@/lib/server/aiKey";
import { reviewCard } from "@/lib/server/cards";
import { generateJson, MODEL_LITE } from "@/lib/server/gemini";
import { apiUser, json } from "@/lib/server/session";
import { getTodayPlan } from "@/lib/server/today";

export const maxDuration = 30;

const SCHEMA = {
  type: "object",
  properties: { remembered: { type: "array", items: { type: "integer" } }, feedback: { type: "string" } },
  required: ["remembered", "feedback"],
};

/**
 * 백지 인출 (curriculum v2): at the end of the day, write everything you remember from a blank page.
 * Today's concepts the student didn't bring up come back tomorrow as review cards.
 */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { text?: unknown };
  const text = typeof b.text === "string" ? b.text.trim().slice(0, 1500) : "";
  if (!text) return json({ ok: false, reason: "invalid" }, 400);
  const plan = await getTodayPlan(me);
  const ids = [...new Set((plan?.stones ?? []).filter((s) => s.stage !== "warmup").flatMap((s) => s.concept_ids))].slice(0, 30);
  if (!ids.length) return json({ ok: true, items: [], feedback: "오늘 배운 개념이 없어요." });
  const { data } = await me.supabase.from("concepts").select("id, name, summary").in("id", ids);
  const concepts = ids.map((id) => (data ?? []).find((c) => c.id === id)).filter((c): c is { id: string; name: string; summary: string } => !!c);

  const res = await generateJson<{ remembered?: number[]; feedback?: string }>({
    key: (await loadMyKey(me.supabase, me.userId)) ?? "",
    model: MODEL_LITE,
    pool: "chat",
    system:
      "학생이 오늘 배운 걸 백지에 떠올려 썼어. 아래 개념 중 학생 글에 핵심이 맞게 들어간 개념 번호를 remembered에 넣어. 이름만 쓰고 내용이 틀렸으면 넣지 마. " +
      "feedback은 반말 한두 문장: 잘 떠올린 것 칭찬 + 빠진 것 중 가장 중요한 하나.",
    prompt: `오늘 개념:\n${concepts.map((c, i) => `${i + 1}. ${c.name} — ${c.summary}`).join("\n")}\n\n학생 글:\n${text}`,
    schema: SCHEMA,
  });
  if (!res.ok) return json({ ok: false, reason: res.reason });
  const got = new Set((res.data.remembered ?? []).map(Number));
  const items = concepts.map((c, i) => ({ name: c.name, remembered: got.has(i + 1) }));
  // forgotten tonight → back tomorrow
  for (const [i, c] of concepts.entries()) if (!got.has(i + 1)) await reviewCard(me, c.id, false).catch(() => {});
  return json({ ok: true, items, feedback: String(res.data.feedback ?? "").slice(0, 300) });
}

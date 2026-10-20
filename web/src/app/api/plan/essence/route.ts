import { loadGroupKeys, loadMyKey } from "@/lib/server/aiKey";
import { generateJson, MODEL_MAIN } from "@/lib/server/gemini";
import { getReview, REVIEW_ID } from "@/lib/server/reviewPacks";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 60;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    points: { type: "ARRAY", items: { type: "STRING" } },
    traps: { type: "ARRAY", items: { type: "STRING" } },
    exam: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["points", "traps", "exam"],
};

/** 오늘 꺼 복습의 ✨ AI 액기스: 오늘 끝낸 개념 문장 + 오늘 틀린 문제로 꼭 외울 것·헷갈리는 것·시험 포인트. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { id?: unknown };
  if (typeof b.id !== "string" || !REVIEW_ID.test(b.id)) return json({ ok: false, reason: "invalid" }, 400);
  const pack = await getReview(me, b.id);
  if (!pack || (!pack.lines.length && !pack.checks.length)) return json({ ok: false, reason: "empty" });
  const [key, moreKeys] = await Promise.all([loadMyKey(me.supabase, me.userId), loadGroupKeys(me.supabase)]);
  const wrong = pack.checks.filter((q) => q.type !== "blank").map((q) => `- ${q.prompt.split("\n")[0]}${"explanation" in q ? ` → ${q.explanation.slice(0, 200)}` : ""}`);
  const res = await generateJson<{ points?: unknown[]; traps?: unknown[]; exam?: unknown[] }>({
    key: key ?? "",
    moreKeys,
    model: MODEL_MAIN,
    fallback: true,
    system: [
      "너는 고등학생 내신 선생님이야. 학생이 오늘 공부한 교과서 문장과 틀린 문제를 보고, 자기 전에 30초 만에 훑을 '액기스'를 만들어.",
      "points: 오늘 꼭 외울 것 6~10줄 (원인→사건→결과 흐름, 연도·용어·숫자 그대로). traps: 헷갈리기 쉬운 것 2~4줄 (A vs B로). exam: 시험에 나오는 모양 2~4줄.",
      "준 자료 안의 사실만. 한 줄은 짧게. 마크다운 기호 금지.",
    ].join("\n"),
    prompt: `오늘 공부한 문장:\n${pack.lines.map((l) => `- ${l.text}`).join("\n").slice(0, 9000)}\n\n오늘 틀린 문제:\n${wrong.join("\n").slice(0, 3000) || "(없음)"}`,
    schema: SCHEMA,
  });
  if (!res.ok) return json({ ok: false, reason: res.reason });
  const list = (v: unknown[] | undefined, n: number) => (v ?? []).filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 300)).slice(0, n);
  return json({ ok: true, points: list(res.data.points, 10), traps: list(res.data.traps, 4), exam: list(res.data.exam, 4) });
}

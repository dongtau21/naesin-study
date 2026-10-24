import { packChat, type ChatTurn } from "@/lib/server/packChat";
import { adoptCooling, coolingNow } from "@/lib/server/gemini";
import { ndjson } from "@/lib/server/ndjson";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 60;

/** 공부 화면 미니 채팅: { packId, topic(지금 화면), turns(대화) } → 선생님 답. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { packId?: unknown; topic?: unknown; turns?: unknown; stream?: unknown; cool?: unknown };
  const turns = Array.isArray(b.turns)
    ? (b.turns as ChatTurn[]).filter((t) => t && (t.role === "me" || t.role === "ai") && typeof t.text === "string").slice(-12)
    : [];
  if (typeof b.packId !== "string" || !turns.length || turns.at(-1)!.role !== "me") return json({ ok: false, reason: "invalid" }, 400);
  const packId = b.packId;
  const topic = typeof b.topic === "string" ? b.topic : "";
  adoptCooling(b.cool); // 기기가 맡아 둔 "지금 느린 모델"
  // stream: 답 글자가 오는 대로 (lib/server/ndjson)
  if (b.stream === true) return ndjson(async (onText) => ({ ...(await packChat(me, packId, topic, turns, onText)), cool: coolingNow() }));
  return json(await packChat(me, packId, topic, turns));
}

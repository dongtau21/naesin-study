import { answerDuel, challenge } from "@/lib/server/duels";
import { apiUser, json } from "@/lib/server/session";

/** ⚔️ 이번 주 1:1 대결 신청 (같은 그룹 친구, 주마다 한 번). */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { to?: unknown };
  if (typeof b.to !== "string" || !/^[0-9a-f-]{36}$/.test(b.to)) return json({ ok: false, reason: "invalid" }, 400);
  const r = await challenge(me, b.to);
  return json(r === "failed" ? { ok: false, reason: "failed" } : { ok: true, already: r === "already" });
}

/** 받은 대결 수락 / 거절. */
export async function PATCH(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { id?: unknown; accept?: unknown };
  if (typeof b.id !== "number") return json({ ok: false, reason: "invalid" }, 400);
  return json({ ok: await answerDuel(me, b.id, b.accept === true) });
}

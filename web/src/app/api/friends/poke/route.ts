import { poke } from "@/lib/server/friends";
import { apiUser, json } from "@/lib/server/session";

/** 찌르기 a friend who hasn't studied today (once a day each). */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { id?: unknown };
  if (typeof b.id !== "string") return json({ ok: false, reason: "invalid" }, 400);
  const r = await poke(me, b.id);
  return json(r === "failed" ? { ok: false, reason: "failed" } : { ok: true, already: r === "already" });
}

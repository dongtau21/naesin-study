import { applyUndo } from "@/lib/server/changes";
import { apiUser, json } from "@/lib/server/session";

/** 바꾼 것 하나 되돌리기: { id } → ok | gone(이미 되돌림) | failed. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { id?: unknown };
  if (typeof b.id !== "number" || !Number.isInteger(b.id)) return json({ ok: false, reason: "invalid" }, 400);
  const r = await applyUndo(me, b.id);
  return json({ ok: r === "ok", reason: r === "ok" ? undefined : r });
}

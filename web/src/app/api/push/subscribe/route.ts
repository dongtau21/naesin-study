import { dropSub, saveSub } from "@/lib/server/push";
import { apiUser, json } from "@/lib/server/session";

type Body = { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
const ok = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

/** 이 기기 등록: 브라우저 PushSubscription.toJSON() 그대로 */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as Body;
  if (!ok(b.endpoint, 1000) || !b.endpoint.startsWith("https://") || !ok(b.keys?.p256dh, 200) || !ok(b.keys?.auth, 100)) return json({ ok: false, reason: "invalid" }, 400);
  return json({ ok: await saveSub(me, { endpoint: b.endpoint, p256dh: b.keys.p256dh, auth: b.keys.auth }) });
}

/** 이 기기 해제 */
export async function DELETE(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as Body;
  if (ok(b.endpoint, 1000)) await dropSub(me, b.endpoint);
  return json({ ok: true });
}

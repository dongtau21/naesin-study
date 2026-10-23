import { testNotice } from "@/lib/notify";
import { loadPrefs } from "@/lib/prefs";
import { dropSub, keysFor, mySubs, send } from "@/lib/server/push";
import { apiUser, json } from "@/lib/server/session";

/** 설정의 '시험 알림 보내기': 내 기기 전부에 지금 한 번 */
export async function POST() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const keys = await keysFor(me.supabase, null);
  if (!keys) return json({ ok: false, reason: "setup" });
  const subs = await mySubs(me);
  if (!subs.length) return json({ ok: false, reason: "nodevice" });
  const n = testNotice((await loadPrefs(me.supabase)).notify?.level ?? "spicy");
  let sent = 0;
  for (const s of subs) {
    const r = await send(keys, s, n);
    if (r === "ok") sent++;
    if (r === "gone") await dropSub(me, s.endpoint);
  }
  return json({ ok: sent > 0, sent, reason: sent ? undefined : "failed" });
}

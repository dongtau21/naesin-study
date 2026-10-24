import { createClient } from "@supabase/supabase-js";
import { chooseNotice, kstClock, parseNotify, type NotifyState } from "@/lib/notify";
import { keysFor, send, type Sub } from "@/lib/server/push";
import { supabaseEnv } from "@/lib/supabase/env";

type Row = Sub & {
  user_id: string;
  notify: unknown;
  state: Partial<NotifyState> | null;
  studied_today: boolean;
  studied_yesterday: boolean;
  kinds_today: string[] | null;
  last_sent: string | null;
  rival_name: string | null;
  rival_gap: number | null;
};

function parseState(s: Row["state"]): NotifyState | null {
  if (!s || typeof s.day !== "string" || typeof s.done !== "number" || typeof s.total !== "number") return null;
  return { day: s.day, done: s.done, total: s.total, behind: s.behind === true, exam: typeof s.exam === "string" ? s.exam : null, rest: s.rest === true };
}

/**
 * 15분마다 Supabase pg_cron이 부름 (SQL 0026). 토큰은 데이터베이스가 만들고 보내 주며, 틀리면 함수가 거절한다.
 * 사람마다 lib/notify.ts 규칙으로 지금 보낼 말 하나를 골라 그 사람 기기 전부에 보낸다.
 */
export async function POST(request: Request) {
  const token = request.headers.get("x-push-token");
  if (!token || token.length > 100) return Response.json({ ok: false }, { status: 401 });
  const { url, key } = supabaseEnv();
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const keys = await keysFor(db, token);
  if (!keys) return Response.json({ ok: false, reason: "nokeys" });
  const { data, error } = await db.rpc("push_due", { token });
  if (error) return Response.json({ ok: false }, { status: 401 });

  const byUser = new Map<string, Row[]>();
  for (const r of (data as Row[] | null) ?? []) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r]);

  const now = new Date();
  let sent = 0;
  for (const [userId, rows] of byUser) {
    const r = rows[0];
    const n = chooseNotice({
      now,
      prefs: parseNotify(r.notify),
      state: parseState(r.state),
      studiedToday: r.studied_today,
      studiedYesterday: r.studied_yesterday,
      sentKinds: r.kinds_today ?? [],
      lastSentAt: r.last_sent ? new Date(r.last_sent) : null,
      rival: r.rival_name && r.rival_gap && r.rival_gap > 0 ? { name: r.rival_name, gap: r.rival_gap } : null,
    });
    if (!n) continue;
    // 앱 아이콘 숫자 = 오늘 남은 돌 (오늘 기록이 있을 때만)
    const st = parseState(r.state);
    const badge = st && st.day === kstClock(now).day ? Math.max(0, st.total - st.done) : undefined;
    let any = false;
    for (const s of rows) {
      const res = await send(keys, s, n, badge);
      if (res === "ok") any = true;
      if (res === "gone") await db.rpc("push_drop", { token, ep: s.endpoint });
    }
    if (any) {
      sent++;
      await db.rpc("push_mark", { token, u: userId, k: n.kind });
    }
  }
  return Response.json({ ok: true, people: byUser.size, sent });
}

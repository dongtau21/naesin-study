import type { SupabaseClient } from "@supabase/supabase-js";
import webpush from "web-push";
import type { Notice } from "@/lib/notify";

type Me = { supabase: SupabaseClient; userId: string };
export type Sub = { endpoint: string; p256dh: string; auth: string };
type Keys = { pub: string; priv: string };

const CONTACT = "mailto:admin@naesinstudy.cloud";

/** 기기 등록에 쓰는 공개 키. 처음이면 여기서 한 쌍 만들어 데이터베이스에 넣는다. null = SQL 0026 전. */
export async function publicKey(me: Me): Promise<string | null> {
  const { data, error } = await me.supabase.rpc("push_public_key");
  if (error) return null;
  if (data) return data as string;
  const k = webpush.generateVAPIDKeys();
  await me.supabase.rpc("push_init_vapid", { pub: k.publicKey, priv: k.privateKey });
  const again = await me.supabase.rpc("push_public_key");
  return (again.data as string | null) ?? null;
}

export async function saveSub(me: Me, sub: Sub): Promise<boolean> {
  const { error } = await me.supabase.from("push_subs").upsert({ ...sub, user_id: me.userId });
  return !error;
}

export async function dropSub(me: Me, endpoint: string): Promise<void> {
  await me.supabase.from("push_subs").delete().eq("endpoint", endpoint);
}

export async function saveState(me: Me, state: object): Promise<boolean> {
  const { error } = await me.supabase.from("push_state").upsert({ user_id: me.userId, state, updated_at: new Date().toISOString() });
  return !error;
}

export async function keysFor(supabase: SupabaseClient, token: string | null): Promise<Keys | null> {
  const { data, error } = await supabase.rpc("push_keys", { token });
  const row = (data as Keys[] | null)?.[0];
  return error || !row?.pub || !row.priv ? null : row;
}

/** 내가 오늘 찌른 친구의 기기들 + 그 친구의 알림 설정 + 내 이름 (SQL 0027 전이면 빈 목록) */
export async function pokeTargets(me: Me, friendId: string): Promise<(Sub & { notify: unknown; from_name: string })[]> {
  const { data, error } = await me.supabase.rpc("push_poke_targets", { friend: friendId });
  return error ? [] : ((data as (Sub & { notify: unknown; from_name: string })[] | null) ?? []);
}

/** 한 기기로 보내기. "gone" = 구독이 끊김(지워야 함) */
/** badge = 앱 아이콘에 띄울 오늘 남은 돌 수 (모르면 안 바꿈) */
export async function send(keys: Keys, sub: Sub, n: Notice, badge?: number): Promise<"ok" | "gone" | "failed"> {
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: n.kind, ...(badge !== undefined ? { badge } : {}) }),
      { vapidDetails: { subject: CONTACT, publicKey: keys.pub, privateKey: keys.priv }, TTL: 3600, urgency: "normal" },
    );
    return "ok";
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    return code === 404 || code === 410 ? "gone" : "failed";
  }
}

/** 내 기기 전부 */
export async function mySubs(me: Me): Promise<Sub[]> {
  const { data } = await me.supabase.from("push_subs").select("endpoint, p256dh, auth");
  return (data as Sub[] | null) ?? [];
}

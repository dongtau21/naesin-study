import type { SupabaseClient } from "@supabase/supabase-js";
import type { Friend } from "@/lib/friends";
import { studyDate } from "@/lib/setup";
import { parseNotify, pokeNotice, quietNow } from "@/lib/notify";
import { keysFor, pokeTargets, send } from "./push";

type Me = { supabase: SupabaseClient; userId: string };

/** Me and my group (null until migration 0018 has run). */
export async function groupBoard(me: Me): Promise<Friend[] | null> {
  const { data, error } = await me.supabase.rpc("group_board", { today: studyDate(new Date()) });
  return error ? null : ((data as Friend[] | null) ?? []);
}

/** 찌르기: once per friend per day. */
export async function poke(me: Me, friendId: string): Promise<"ok" | "already" | "failed"> {
  const { error } = await me.supabase.from("pokes").insert({ to_user: friendId, day: studyDate(new Date()) });
  if (error) return error.code === "23505" ? "already" : "failed";
  await pushPoke(me, friendId).catch(() => {});
  return "ok";
}

/** 친구 기기에 찌르기 알림 (그 친구가 알림을 켰고 지금이 조용한 시간이 아닐 때만). 실패해도 찌르기는 된 것. */
async function pushPoke(me: Me, friendId: string) {
  const targets = await pokeTargets(me, friendId);
  if (!targets.length) return;
  const prefs = parseNotify(targets[0].notify);
  if (quietNow(new Date(), prefs)) return;
  const keys = await keysFor(me.supabase, null);
  if (!keys) return;
  const n = pokeNotice(prefs.level, targets[0].from_name);
  await Promise.all(targets.map((t) => send(keys, t, n)));
}

/** Pokes for me today I haven't seen yet (names only), marked seen as they're read. */
export async function myNewPokes(me: Me): Promise<string[]> {
  const { data, error } = await me.supabase.from("pokes").select("id, from_user").eq("to_user", me.userId).eq("seen", false).limit(10);
  if (error || !data?.length) return [];
  await me.supabase.from("pokes").update({ seen: true }).in("id", data.map((p) => p.id));
  const board = (await groupBoard(me)) ?? [];
  return data.map((p) => board.find((f) => f.id === p.from_user)?.name ?? "친구");
}

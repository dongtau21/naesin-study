// 친구 대결·리그·지금 공부 중 (0024). 표가 아직 없으면(SQL 전) 전부 null → 화면은 그 칸만 숨긴다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { studyDate } from "@/lib/setup";

type Me = { supabase: SupabaseClient; userId: string };

export type Live = { id: string; name: string; subject: string; started_at: string; is_me: boolean };
export type Duel = { id: number; week: string; other: string; other_name: string; i_sent: boolean; status: "pending" | "accepted" | "declined"; my_score: number; their_score: number };
export type LeagueRow = { id: string; name: string; is_me: boolean; tier: number; score: number };

/** 이번 주 월요일 (공부 날짜 기준). */
export function mondayOf(day = studyDate(new Date())): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export async function groupLive(me: Me): Promise<Live[] | null> {
  const { data, error } = await me.supabase.rpc("group_live");
  return error ? null : ((data as Live[]) ?? []);
}

/** "지금 이 과목 공부 중" — 타이머와 공부 화면이 1분마다 부른다. */
export async function livePing(me: Me, subject: string): Promise<void> {
  await me.supabase.rpc("live_ping", { subj: subject });
}

export async function liveStop(me: Me): Promise<void> {
  await me.supabase.from("live_study").delete().eq("user_id", me.userId);
}

export async function myDuels(me: Me): Promise<Duel[] | null> {
  const { data, error } = await me.supabase.rpc("my_duels", { monday: mondayOf() });
  return error ? null : ((data as Duel[]) ?? []);
}

export async function challenge(me: Me, to: string): Promise<"ok" | "already" | "failed"> {
  const { error } = await me.supabase.from("duels").insert({ to_user: to, week: mondayOf() });
  if (!error) return "ok";
  return error.code === "23505" ? "already" : "failed";
}

export async function answerDuel(me: Me, id: number, accept: boolean): Promise<boolean> {
  const { error } = await me.supabase.from("duels").update({ status: accept ? "accepted" : "declined" }).eq("id", id).eq("to_user", me.userId);
  return !error;
}

export async function leagueBoard(me: Me): Promise<LeagueRow[] | null> {
  const { data, error } = await me.supabase.rpc("league_board", { monday: mondayOf() });
  return error ? null : ((data as LeagueRow[]) ?? []);
}

/** 타이머로 잰 시간: 팩 공부 기록(pack_activity)에 "timer:과목"으로 → 연속·기록·친구 점수에 그대로 잡힌다. */
export async function logTimer(me: Me, subject: string, ms: number): Promise<boolean> {
  const { error } = await me.supabase.from("pack_activity").insert({ pack_id: `timer:${subject}`.slice(0, 80), study_date: studyDate(new Date()), kind: "step", correct: null, ms: Math.max(0, Math.min(600_000, Math.round(ms))) });
  return !error;
}

/** 오늘 푼 팩 문제 수·맞힌 수 (오늘 할 일 "다 끝냈을 때" 정답률). */
export async function todayAnswers(me: Me): Promise<{ answers: number; correct: number }> {
  const { data } = await me.supabase.from("pack_activity").select("correct").eq("study_date", studyDate(new Date())).eq("kind", "answer").limit(5000);
  const rows = data ?? [];
  return { answers: rows.length, correct: rows.filter((r) => r.correct === true).length };
}

/** 오늘 과목별 공부 시간(분): 팩 공부 + 타이머. */
export async function todayMinutes(me: Me, subjectOf: (packId: string) => string | null): Promise<Record<string, number>> {
  const { data } = await me.supabase.from("pack_activity").select("pack_id, ms").eq("study_date", studyDate(new Date())).limit(5000);
  const out: Record<string, number> = {};
  for (const r of data ?? []) {
    const id = r.pack_id as string;
    const subject = id.startsWith("timer:") ? id.slice(6) : subjectOf(id);
    if (subject) out[subject] = (out[subject] ?? 0) + (r.ms as number) / 60000;
  }
  for (const k of Object.keys(out)) out[k] = Math.round(out[k]);
  return out;
}

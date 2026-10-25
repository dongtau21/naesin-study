import type { SupabaseClient } from "@supabase/supabase-js";
import { getPack } from "./packs";
import { listPeople } from "./people";

type Me = { supabase: SupabaseClient; userId: string };

/** 관리자 패널 '신고' 한 줄 (공부 팩 신고 또는 AI 문제 신고) */
export type Report = {
  key: string;
  table: "pack_reports" | "question_reports";
  id: number;
  /** 무엇이 문제인지 (범위 아님 · 빠짐 · 틀림 · 정답 틀림 · 애매함 · 오타 · 기타) */
  kind: string;
  /** 어디 — 팩 제목 또는 문제 첫 줄 */
  where: string;
  href: string | null;
  note: string | null;
  who: string;
  at: string;
};

const PACK_KIND: Record<string, string> = { not_in_range: "범위 아님", missing: "범위 빠짐", wrong: "내용 틀림" };
const QUESTION_KIND: Record<string, string> = { wrong_answer: "정답 틀림", unclear: "애매함", not_in_range: "범위 아님", typo: "오타", other: "기타" };

/**
 * 친구들이 보낸 신고 전부, 새것 먼저 (관리자만 — 데이터베이스가 막음, 아니면 빈 목록).
 * 공부 팩 신고는 팩 제목·바로 가기, AI 문제 신고는 문제 첫 줄.
 */
export async function listReports(me: Me): Promise<Report[]> {
  const [pack, question, people] = await Promise.all([
    me.supabase.from("pack_reports").select("id, user_id, pack_id, kind, note, created_at").order("created_at", { ascending: false }).limit(100),
    me.supabase.from("question_reports").select("id, user_id, reason, note, created_at, questions(prompt)").order("created_at", { ascending: false }).limit(100),
    listPeople(me),
  ]);
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? (id === me.userId ? "나" : "친구");
  const rows: Report[] = [
    ...((pack.data ?? []) as { id: number; user_id: string; pack_id: string; kind: string; note: string | null; created_at: string }[]).map((r) => ({
      key: `p${r.id}`,
      table: "pack_reports" as const,
      id: r.id,
      kind: PACK_KIND[r.kind] ?? r.kind,
      where: getPack(r.pack_id)?.title ?? r.pack_id,
      href: getPack(r.pack_id) ? `/study/${r.pack_id}` : null,
      note: r.note,
      who: name(r.user_id),
      at: r.created_at,
    })),
    ...((question.data ?? []) as unknown as { id: number; user_id: string; reason: string; note: string | null; created_at: string; questions: { prompt: string } | null }[]).map((r) => ({
      key: `q${r.id}`,
      table: "question_reports" as const,
      id: r.id,
      kind: QUESTION_KIND[r.reason] ?? r.reason,
      where: (r.questions?.prompt ?? "AI가 만든 문제").split("\n")[0].slice(0, 80),
      href: null,
      note: r.note,
      who: name(r.user_id),
      at: r.created_at,
    })),
  ];
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

/** 처리함 = 지우기 (SQL 0029 전이면 false) */
export async function clearReport(me: Me, table: Report["table"], id: number): Promise<boolean> {
  const { error, count } = await me.supabase.from(table).delete({ count: "exact" }).eq("id", id);
  return !error && (count ?? 0) > 0;
}

import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanPrefs } from "@/lib/plan";
import { loadPrefs, savePrefs, type Prefs } from "@/lib/prefs";
import { studyDate } from "@/lib/setup";
import { saveProgress } from "./packProgress";
import { deleteProject } from "./projects";

type Me = { supabase: SupabaseClient; userId: string };

/** AI 어시스턴트가 바꾼 것 (SQL 0025 assistant_changes). 채팅 카드 · "오늘 AI가 바꾼 것" · 되돌리기. */
export type ChangeKind = "add" | "redo" | "done" | "hide" | "show" | "plan" | "note";
export type Undo =
  | { type: "deleteProject"; id: string }
  | { type: "progress"; packId: string; data: unknown }
  | { type: "hidden"; hidden: string[] }
  | { type: "deleteNotes"; ids: string[] }
  | { type: "plan"; plan: PlanPrefs | null }
  /** 설정(알림·도와주는 친구·소리) 통째로 이전 값 */
  | { type: "prefs"; prefs: Prefs }
  /** 시험 이름·날짜 */
  | { type: "exam"; name: string; date: string }
  /** 과목 범위 글 (null = 범위 칸 비움) */
  | { type: "range"; subject: string; range: string | null };
export type Change = { id: number; kind: ChangeKind; label: string; href: string | null; undoable: boolean; undone: boolean; created_at: string };

/** 기록하고 id를 준다. 표가 아직 없거나(SQL 0025 전) 실패하면 null — 카드는 되돌리기 없이 보인다. */
export async function recordChange(me: Me, c: { label: string; href?: string; kind: ChangeKind; undo?: Undo }): Promise<number | null> {
  const { data, error } = await me.supabase
    .from("assistant_changes")
    .insert({ user_id: me.userId, study_date: studyDate(new Date()), kind: c.kind, label: c.label.slice(0, 200), href: c.href ?? null, undo: c.undo ?? null })
    .select("id")
    .single();
  return error || !data ? null : (data.id as number);
}

/** 그날 바꾼 것 (최근 것부터). 표가 없으면 null. */
export async function listChanges(me: Me, day: string): Promise<Change[] | null> {
  const { data, error } = await me.supabase.from("assistant_changes").select("id, kind, label, href, undo, undone, created_at").eq("study_date", day).order("id", { ascending: false }).limit(50);
  if (error || !data) return null;
  return data.map((r) => ({ id: r.id as number, kind: r.kind as ChangeKind, label: r.label as string, href: (r.href as string | null) ?? null, undoable: !!r.undo, undone: !!r.undone, created_at: r.created_at as string }));
}

/** 되돌리기: 기록된 이전 상태로. 이미 되돌렸거나 없으면 "gone". */
export async function applyUndo(me: Me, id: number): Promise<"ok" | "gone" | "failed"> {
  const { data, error } = await me.supabase.from("assistant_changes").select("undo, undone").eq("id", id).maybeSingle();
  if (error) return "failed";
  if (!data || data.undone || !data.undo) return "gone";
  const u = data.undo as Undo;
  let ok = false;
  switch (u.type) {
    case "deleteProject":
      ok = await deleteProject(me, u.id);
      break;
    case "progress":
      ok = (await saveProgress(me, u.packId, (u.data as object | null) ?? {})) === "ok";
      break;
    case "hidden":
    case "plan": {
      const prefs = await loadPrefs(me.supabase);
      ok = (await savePrefs(me.supabase, u.type === "hidden" ? { ...prefs, hidden: u.hidden } : { ...prefs, plan: u.plan ?? undefined })).ok;
      break;
    }
    case "prefs":
      ok = (await savePrefs(me.supabase, u.prefs)).ok;
      break;
    case "exam": {
      const res = await me.supabase.from("exams").update({ name: u.name, exam_date: u.date }).eq("user_id", me.userId);
      ok = !res.error;
      break;
    }
    case "range": {
      const { data: exam } = await me.supabase.from("exams").select("id").eq("user_id", me.userId).maybeSingle();
      const res = exam ? await me.supabase.from("exam_subjects").update({ range_text: u.range }).eq("exam_id", exam.id).eq("subject", u.subject) : { error: true };
      ok = !res.error;
      break;
    }
    case "deleteNotes": {
      const res = await me.supabase.from("pack_notes").delete().in("id", u.ids);
      ok = !res.error;
      break;
    }
  }
  if (!ok) return "failed";
  const res = await me.supabase.from("assistant_changes").update({ undone: true }).eq("id", id);
  return res.error ? "failed" : "ok";
}

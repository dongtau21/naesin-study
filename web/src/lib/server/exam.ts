import { cache } from "react";
import { createServerSupabase } from "@/lib/supabase/server";

/** The signed-in person's current exam, or null (none yet, or it can't be read). */
export const getMyExam = cache(async function getMyExam(): Promise<{ name: string; exam_date: string } | null> {
  try {
    const supabase = await createServerSupabase();
    const { data } = await supabase.auth.getClaims();
    const id = data?.claims?.sub;
    if (!id) return null;
    const { data: row, error } = await supabase.from("exams").select("name, exam_date").eq("user_id", id).maybeSingle();
    return error || !row ? null : row;
  } catch {
    return null;
  }
});

/** The current exam with its subjects, to prefill "시험 바꾸기". */
export async function getMyExamForEdit(): Promise<{ name: string; date: string; subjects: { subject: string; range: string | null }[] } | null> {
  try {
    const supabase = await createServerSupabase();
    const { data } = await supabase.auth.getClaims();
    const id = data?.claims?.sub;
    if (!id) return null;
    const { data: exam } = await supabase.from("exams").select("id, name, exam_date").eq("user_id", id).maybeSingle();
    if (!exam) return null;
    const { data: subjects } = await supabase.from("exam_subjects").select("subject, range_text").eq("exam_id", exam.id);
    return { name: exam.name, date: exam.exam_date, subjects: (subjects ?? []).map((s) => ({ subject: s.subject, range: s.range_text })) };
  } catch {
    return null;
  }
}

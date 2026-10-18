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

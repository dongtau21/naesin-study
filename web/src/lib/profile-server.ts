import { cache } from "react";
import { createServerSupabase } from "@/lib/supabase/server";

export type MyProfile = { name: string | null; school: string | null; grade: number | null; prefs: Record<string, unknown> };

/** The signed-in person's profile on the server, or null when it can't be read. Read once per request. */
export const getMyProfile = cache(async function getMyProfile(): Promise<MyProfile | null> {
  try {
    const supabase = await createServerSupabase();
    const { data } = await supabase.auth.getClaims();
    const id = data?.claims?.sub;
    if (!id) return null;
    const { data: row, error } = await supabase
      .from("profiles")
      .select("name, school, grade, prefs")
      .eq("id", id)
      .maybeSingle();
    if (error || !row) return null;
    return { name: row.name, school: row.school, grade: row.grade, prefs: row.prefs ?? {} };
  } catch {
    return null;
  }
});

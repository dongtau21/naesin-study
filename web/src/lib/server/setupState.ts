import { cache } from "react";
import { isBuddyId } from "@/lib/buddies";
import { groupKey, parsePrefs } from "@/lib/prefs";
import { setupStep, type SetupState } from "@/lib/setup";
import { createServerSupabase } from "@/lib/supabase/server";

/** What the signed-in person has finished so far; null if it can't be read. */
export const getSetupState = cache(async function getSetupState(): Promise<SetupState | null> {
  try {
    const supabase = await createServerSupabase();
    const { data } = await supabase.auth.getClaims();
    const id = data?.claims?.sub;
    if (!id) return null;
    const [profile, key, schedule, exam] = await Promise.all([
      supabase.from("profiles").select("privacy_ack_at, prefs, study_habit, school, grade").eq("id", id).maybeSingle(),
      supabase.from("ai_keys").select("user_id").eq("user_id", id).maybeSingle(),
      supabase.from("schedules").select("user_id").eq("user_id", id).maybeSingle(),
      supabase.from("exams").select("id, exam_subjects(level)").eq("user_id", id).maybeSingle(),
    ]);
    if (profile.error || key.error || schedule.error || exam.error) return null;
    return {
      hasBuddy: isBuddyId((profile.data?.prefs as { buddy?: unknown } | null)?.buddy),
      privacyAck: Boolean(profile.data?.privacy_ack_at),
      groupOk: (() => {
        const key = groupKey(profile.data?.school as string | null, profile.data?.grade as number | null);
        return key !== null && parsePrefs(profile.data?.prefs).group === key;
      })(),
      // the app's shared Gemini key (server env) stands in for anyone without their own
      hasKey: Boolean(key.data) || Boolean(process.env.GEMINI_API_KEY),
      hasSchedule: Boolean(schedule.data),
      hasExam: Boolean(exam.data),
      // the 내 상태 survey: every exam subject has a level, and the study habit is known
      hasLevels:
        Boolean(profile.data?.study_habit) &&
        ((exam.data?.exam_subjects as { level: number | null }[] | undefined) ?? []).every((s) => s.level !== null),
    };
  } catch {
    return null;
  }
});

export async function currentSetupStep() {
  const state = await getSetupState();
  return state ? setupStep(state) : null;
}

import { gradeScale, HABITS, STARTS, validLevel, type SubjectLevel } from "@/lib/levels";
import { apiUser, json } from "@/lib/server/session";

/** Save the 내 상태 survey: per-subject level and grades, study habit, and where to start. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const body = (await request.json().catch(() => ({}))) as { levels?: unknown; habit?: unknown; start?: unknown };

  const [{ data: profile }, { data: exam }] = await Promise.all([
    me.supabase.from("profiles").select("grade, prefs").eq("id", me.userId).maybeSingle(),
    me.supabase.from("exams").select("id, exam_subjects(subject)").eq("user_id", me.userId).maybeSingle(),
  ]);
  if (!exam) return json({ ok: false, reason: "noexam" }, 400);
  const subjects = ((exam.exam_subjects as { subject: string }[] | null) ?? []).map((s) => s.subject);
  const scale = gradeScale(profile?.grade);

  const bad = () => json({ ok: false, reason: "invalid" }, 400);
  if (!HABITS.some((h) => h.id === body.habit) || !STARTS.some((s) => s.id === body.start)) return bad();
  if (!Array.isArray(body.levels)) return bad();
  const levels: SubjectLevel[] = [];
  for (const raw of body.levels) {
    const l = validLevel(raw, scale, subjects);
    if (!l || levels.some((x) => x.subject === l.subject)) return bad();
    levels.push(l);
  }
  if (levels.length !== subjects.length) return bad();

  for (const l of levels) {
    const { data: updated, error } = await me.supabase
      .from("exam_subjects")
      .update({ level: l.level, last_grade: l.last_grade, target_grade: l.target_grade })
      .eq("exam_id", exam.id)
      .eq("subject", l.subject)
      .select("subject");
    // no row changed = not saved (never report success for a silent no-op)
    if (error || updated?.length !== 1) return json({ ok: false, reason: "failed" });
  }
  const prefs = { ...((profile?.prefs as Record<string, unknown> | null) ?? {}), start: body.start };
  const { data: saved, error } = await me.supabase.from("profiles").update({ study_habit: body.habit, prefs }).eq("id", me.userId).select("id");
  return error || saved?.length !== 1 ? json({ ok: false, reason: "failed" }) : json({ ok: true });
}

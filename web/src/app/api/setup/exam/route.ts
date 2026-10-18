import { EXAM_NAMES, studyDate, SUBJECTS } from "@/lib/setup";
import { apiUser, json } from "@/lib/server/session";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SUBJECT_IDS: string[] = SUBJECTS.map((s) => s.id);

/** Save the current exam (one per person) and replace its subjects. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);

  const body = (await request.json().catch(() => ({}))) as { name?: unknown; date?: unknown; subjects?: unknown };
  const name = body.name;
  const date = typeof body.date === "string" ? body.date : "";
  const subjects = Array.isArray(body.subjects) ? body.subjects : [];

  const bad = () => json({ ok: false, reason: "invalid" }, 400);
  if (typeof name !== "string" || !(EXAM_NAMES as readonly string[]).includes(name)) return bad();
  if (!DATE.test(date) || date < studyDate(new Date())) return bad();
  if (subjects.length === 0) return bad();

  const rows: { subject: string; range_text: string | null }[] = [];
  for (const s of subjects as { subject?: unknown; range?: unknown }[]) {
    if (typeof s?.subject !== "string" || !SUBJECT_IDS.includes(s.subject)) return bad();
    if (rows.some((r) => r.subject === s.subject)) return bad();
    const range = typeof s.range === "string" ? s.range.trim() : "";
    if (range.length > 500) return bad();
    rows.push({ subject: s.subject, range_text: range || null });
  }

  const exam = await me.supabase
    .from("exams")
    .upsert({ user_id: me.userId, name, exam_date: date }, { onConflict: "user_id" })
    .select("id")
    .single();
  if (exam.error || !exam.data) return json({ ok: false, reason: "failed" });

  // Write the new subjects first, then remove the dropped ones: a failure never leaves the exam empty.
  const saved = await me.supabase
    .from("exam_subjects")
    .upsert(rows.map((r) => ({ exam_id: exam.data.id, ...r })))
    .select("subject");
  if (saved.error || saved.data?.length !== rows.length) return json({ ok: false, reason: "failed" });

  const keep = rows.map((r) => r.subject);
  const dropped = await me.supabase
    .from("exam_subjects")
    .delete()
    .eq("exam_id", exam.data.id)
    .not("subject", "in", `(${keep.join(",")})`);
  if (dropped.error) return json({ ok: false, reason: "failed" });

  return json({ ok: true });
}

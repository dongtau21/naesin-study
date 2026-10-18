import type { SupabaseClient } from "@supabase/supabase-js";
import type { CourseConcept } from "@/lib/coursePath";
import { SUBJECTS, type SubjectId } from "@/lib/setup";

type Me = { supabase: SupabaseClient; userId: string };

export type Course = {
  subjects: SubjectId[];
  concepts: CourseConcept[];
  /** concepts still waiting for questions, per subject ("문제 준비 중") */
  pending: Partial<Record<SubjectId, number>>;
};

type Row = {
  id: string;
  name: string;
  subject: string;
  page: number | null;
  photo: number | null;
  material_id: string;
  materials: { title: string } | { title: string }[] | null;
  questions: { verified: boolean }[];
};

/** Every concept of the exam subjects, in the planner's order, with my progress on each. */
export async function getCourse(me: Me): Promise<Course> {
  const { data: exam } = await me.supabase.from("exams").select("exam_subjects(subject)").eq("user_id", me.userId).maybeSingle();
  const picked = ((exam?.exam_subjects as { subject: string }[] | null) ?? []).map((s) => s.subject);
  const subjects = SUBJECTS.map((s) => s.id).filter((id) => picked.includes(id));
  if (!subjects.length) return { subjects, concepts: [], pending: {} };

  const [{ data }, { data: progress }, { data: marks }] = await Promise.all([
    me.supabase
      .from("concepts")
      .select("id, name, subject, page, photo, material_id, materials(title), questions(verified)")
      .in("subject", subjects)
      .order("created_at")
      .limit(1000),
    me.supabase.from("concept_progress").select("concept_id, state").eq("user_id", me.userId),
    me.supabase.from("emphasis").select("concept_id").eq("user_id", me.userId),
  ]);
  const marked = new Set((marks ?? []).map((m) => m.concept_id as string));
  const rows = (data ?? []) as Row[];
  const state = new Map((progress ?? []).map((p) => [p.concept_id as string, p.state as CourseConcept["state"]]));
  const rank = new Map<string, number>();
  for (const c of rows) if (!rank.has(c.material_id)) rank.set(c.material_id, rank.size);

  const pending: Course["pending"] = {};
  const concepts: CourseConcept[] = [];
  for (const c of rows) {
    const subject = c.subject as SubjectId;
    if (!c.questions?.some((q) => q.verified)) {
      pending[subject] = (pending[subject] ?? 0) + 1;
      continue;
    }
    const material = Array.isArray(c.materials) ? c.materials[0] : c.materials;
    concepts.push({
      id: c.id,
      name: c.name,
      subject,
      order: rank.get(c.material_id)! * 100_000 + (c.page ?? c.photo ?? 0),
      state: state.get(c.id) ?? "new",
      material_id: c.material_id,
      material: material?.title ?? "자료",
      page: c.page,
      photo: c.photo,
      emphasized: marked.has(c.id),
    });
  }
  return { subjects, concepts, pending };
}

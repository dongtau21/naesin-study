import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { gradeScale } from "@/lib/levels";
import { apiUser } from "@/lib/server/session";
import { SUBJECTS, type SubjectId } from "@/lib/setup";
import { LevelScreen } from "./LevelScreen";

export default function LevelPage() {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithSubjects />
      </Suspense>
    </PageFrame>
  );
}

async function WithSubjects() {
  const me = await apiUser();
  if (!me) return <EmptyState title="다시 로그인해 주세요" action={{ label: "로그인", href: "/login" }} />;
  const [{ data: profile }, { data: exam }] = await Promise.all([
    me.supabase.from("profiles").select("grade").eq("id", me.userId).maybeSingle(),
    me.supabase.from("exams").select("exam_subjects(subject)").eq("user_id", me.userId).maybeSingle(),
  ]);
  const picked = ((exam?.exam_subjects as { subject: string }[] | null) ?? []).map((s) => s.subject);
  if (picked.length === 0) return <EmptyState title="시험부터 등록해요" action={{ label: "시험 등록하기", href: "/setup/exam" }} />;
  // always in the app's subject order
  const subjects = SUBJECTS.map((s) => s.id).filter((id): id is SubjectId => picked.includes(id));
  return <LevelScreen subjects={subjects} scale={gradeScale(profile?.grade)} />;
}

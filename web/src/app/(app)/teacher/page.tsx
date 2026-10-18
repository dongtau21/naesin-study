import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { SUBJECTS, type SubjectId } from "@/lib/setup";
import { apiUser } from "@/lib/server/session";
import { chatHistory } from "@/lib/server/teacher";
import { TeacherChat } from "./TeacherChat";

export default function TeacherPage() {
  return (
    <PageFrame kind="tab">
      <Suspense fallback={<LoadingState />}>
        <WithChat />
      </Suspense>
    </PageFrame>
  );
}

async function WithChat() {
  await connection();
  const me = await apiUser();
  if (!me) return <TeacherChat history={[]} subjects={SUBJECTS.map((s) => s.id)} hasKey={false} />;
  const [history, { data: exam }, { data: key }] = await Promise.all([
    chatHistory(me).catch(() => []),
    me.supabase.from("exams").select("exam_subjects(subject)").eq("user_id", me.userId).maybeSingle(),
    me.supabase.from("ai_keys").select("user_id").eq("user_id", me.userId).maybeSingle(),
  ]);
  const picked = ((exam?.exam_subjects as { subject: string }[] | null) ?? []).map((s) => s.subject as SubjectId);
  return <TeacherChat history={history} subjects={picked.length ? picked : SUBJECTS.map((s) => s.id)} hasKey={!!key} />;
}

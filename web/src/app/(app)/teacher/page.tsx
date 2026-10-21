import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { SUBJECTS, type SubjectId } from "@/lib/setup";
import { apiUser } from "@/lib/server/session";
import { listPacks } from "@/lib/server/packs";
import { chatHistory } from "@/lib/server/teacher";
import { TeacherChat } from "./TeacherChat";

export default function TeacherPage({ searchParams }: PageProps<"/teacher">) {
  return (
    <PageFrame kind="tab">
      <Suspense fallback={<LoadingState />}>
        <WithChat searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

async function WithChat({ searchParams }: Pick<PageProps<"/teacher">, "searchParams">) {
  await connection();
  // 홈의 "직전 모드" 같은 입구가 부탁할 말을 미리 채워 준다
  const q = (await searchParams).q;
  const ask = typeof q === "string" ? q.slice(0, 200) : undefined;
  const me = await apiUser();
  if (!me) return <TeacherChat history={[]} subjects={SUBJECTS.map((s) => s.id)} hasKey={false} ask={ask} />;
  const [history, { data: exam }, { data: key }] = await Promise.all([
    chatHistory(me).catch(() => []),
    me.supabase.from("exams").select("exam_subjects(subject)").eq("user_id", me.userId).maybeSingle(),
    me.supabase.from("ai_keys").select("user_id").eq("user_id", me.userId).maybeSingle(),
  ]);
  const picked = ((exam?.exam_subjects as { subject: string }[] | null) ?? []).map((s) => s.subject as SubjectId);
  const packs = listPacks().map((p) => ({ id: p.id, title: p.title, subject: p.subject }));
  return <TeacherChat history={history} subjects={picked.length ? picked : SUBJECTS.map((s) => s.id)} hasKey={!!key} ask={ask} packs={packs} />;
}

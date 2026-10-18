import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { getLesson } from "@/lib/server/lesson";
import { apiUser } from "@/lib/server/session";
import { LessonScreen } from "./LessonScreen";

export default function LessonPage({ params }: PageProps<"/lesson/[id]">) {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithLesson params={params} />
      </Suspense>
    </PageFrame>
  );
}

async function WithLesson({ params }: Pick<PageProps<"/lesson/[id]">, "params">) {
  // request time: making 개념 카드 reads the clock (AI time budgets) — never part of a prerender
  await connection();
  const [{ id }, me] = await Promise.all([params, apiUser()]);
  if (!me) return <EmptyState title="다시 로그인해 주세요" action={{ label: "로그인", href: "/login" }} />;
  const lesson = await getLesson(me, decodeURIComponent(id));
  if (!lesson || lesson.questions.length === 0) {
    return <EmptyState art="lesson" title="이 돌은 오늘 계획에 없어요" body="날짜가 바뀌었거나 계획을 다시 짰을 수 있어요." action={{ label: "홈으로", href: "/", back: true }} />;
  }
  return <LessonScreen stone={lesson.stone} questions={lesson.questions} cards={lesson.cards} />;
}

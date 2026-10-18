import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { reviewLesson } from "@/lib/server/lesson";
import { apiUser } from "@/lib/server/session";
import { LessonScreen } from "../../lesson/[id]/LessonScreen";

/** 다시 풀기: the questions I missed on one concept. */
export default function ReviewPage({ params }: PageProps<"/review/[concept]">) {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithReview params={params} />
      </Suspense>
    </PageFrame>
  );
}

async function WithReview({ params }: Pick<PageProps<"/review/[concept]">, "params">) {
  const [{ concept }, me] = await Promise.all([params, apiUser()]);
  if (!me) return <EmptyState title="다시 로그인해 주세요" action={{ label: "로그인", href: "/login" }} />;
  const lesson = await reviewLesson(me, concept);
  if (!lesson) return <EmptyState art="lesson" title="다시 풀 문제가 없어요" body="이 개념에서 틀린 문제를 다 맞혔어요." action={{ label: "노트로", href: "/notes", back: true }} />;
  return <LessonScreen stone={lesson.stone} questions={lesson.questions} finishUrl={`/api/review/${concept}/finish`} doneTitle="다시 풀기 완료!" exitHref="/notes" />;
}

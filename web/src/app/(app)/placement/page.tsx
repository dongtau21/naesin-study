import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { placementQuestions } from "@/lib/server/placement";
import { apiUser } from "@/lib/server/session";
import { PlacementFlow } from "./PlacementFlow";

export default function PlacementPage() {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithQuestions />
      </Suspense>
    </PageFrame>
  );
}

async function WithQuestions() {
  const me = await apiUser();
  if (!me) return <EmptyState title="다시 로그인해 주세요" action={{ label: "로그인", href: "/login" }} />;
  const questions = await placementQuestions(me);
  if (questions.length === 0) {
    return <EmptyState art="ai" title="문제가 만들어지면 확인할게요" body="자료를 올리고 AI가 문제를 만들면 바로 실력을 볼 수 있어요." action={{ label: "홈으로", href: "/", back: true }} />;
  }
  const { data } = await me.supabase.from("concepts").select("subject").in("id", questions.map((q) => q.concept_id));
  return <PlacementFlow questions={questions} subjects={new Set((data ?? []).map((c) => c.subject)).size} />;
}

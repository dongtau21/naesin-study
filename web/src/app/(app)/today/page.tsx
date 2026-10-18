import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { apiUser } from "@/lib/server/session";
import { previewPlans } from "@/lib/server/today";
import { TodayFlow } from "./TodayFlow";

export default function TodayPage() {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithPlans />
      </Suspense>
    </PageFrame>
  );
}

async function WithPlans() {
  const me = await apiUser();
  if (!me) return <EmptyState title="다시 로그인해 주세요" action={{ label: "로그인", href: "/login" }} />;
  return <TodayFlow plans={await previewPlans(me)} />;
}

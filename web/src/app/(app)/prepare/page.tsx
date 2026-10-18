import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { apiUser } from "@/lib/server/session";
import { todayStats } from "@/lib/server/today";
import { PrepareScreen } from "./PrepareScreen";

export default function PreparePage() {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithStats />
      </Suspense>
    </PageFrame>
  );
}

async function WithStats() {
  const me = await apiUser();
  if (!me) return <EmptyState title="다시 로그인해 주세요" action={{ label: "로그인", href: "/login" }} />;
  const stats = await todayStats(me);
  return <PrepareScreen total={stats.toGenerate} />;
}

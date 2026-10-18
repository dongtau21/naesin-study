import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { apiUser } from "@/lib/server/session";
import { previewPlans, todayStats } from "@/lib/server/today";
import { defaultCondition, type Habit } from "@/lib/levels";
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
  const [plans, stats, { data: profile }] = await Promise.all([
    previewPlans(me),
    todayStats(me),
    me.supabase.from("profiles").select("study_habit").eq("id", me.userId).maybeSingle(),
  ]);
  return <TodayFlow plans={plans} toGenerate={stats.toGenerate} startCondition={defaultCondition(profile?.study_habit as Habit | null)} />;
}

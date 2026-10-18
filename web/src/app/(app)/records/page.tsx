import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { getMyExam } from "@/lib/server/exam";
import { getRecords } from "@/lib/server/records";
import { apiUser } from "@/lib/server/session";
import { RecordsView } from "./RecordsView";

export default function RecordsPage() {
  return (
    <PageFrame kind="tab">
      <Suspense fallback={<LoadingState />}>
        <WithRecords />
      </Suspense>
    </PageFrame>
  );
}

async function WithRecords() {
  await connection();
  const [exam, me] = await Promise.all([getMyExam(), apiUser()]);
  if (!exam || !me) return <EmptyState art="calendar" title="시험을 등록하면 기록이 쌓여요" action={{ label: "시험 등록하기", href: "/setup" }} />;
  return <RecordsView records={await getRecords(me)} />;
}

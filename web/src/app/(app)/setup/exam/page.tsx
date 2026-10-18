import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { getMyExamForEdit } from "@/lib/server/exam";
import { studyDate } from "@/lib/setup";
import { ExamScreen } from "./ExamScreen";

export default function ExamPage() {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithToday />
      </Suspense>
    </PageFrame>
  );
}

/** "Today" is per request (and per 4am day boundary), never baked in at build time. */
async function WithToday() {
  await connection();
  const initial = await getMyExamForEdit();
  return <ExamScreen today={studyDate(new Date())} initial={initial} />;
}

import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { getMyExamForEdit } from "@/lib/server/exam";
import { studyDate } from "@/lib/setup";
import { apiUser } from "@/lib/server/session";
import { ExamScreen, type SharedExam } from "./ExamScreen";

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
  const [initial, me] = await Promise.all([getMyExamForEdit(), apiUser()]);
  // a friend's exam to offer (empty until migration 0013 has run)
  const shared = me ? ((await me.supabase.rpc("group_exam")).data as SharedExam[] | null)?.[0] ?? null : null;
  return <ExamScreen today={studyDate(new Date())} initial={initial} shared={shared} />;
}

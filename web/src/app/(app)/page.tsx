import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isBuddyId } from "@/lib/buddies";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { RememberedTopBar } from "@/components/RememberedTopBar";
import { LoadingState } from "@/components/states/LoadingState";
import { getMyProfile } from "@/lib/profile-server";
import { getMyExam } from "@/lib/server/exam";
import { apiUser } from "@/lib/server/session";
import { getStreak } from "@/lib/server/records";
import { PackPath } from "./PackPath";
import { listPacks } from "@/lib/server/packs";
import { noteCounts } from "@/lib/server/packNotes";
import { listProjects } from "@/lib/server/projects";
import { parsePlan } from "@/lib/plan";

export default function HomePage() {
  return (
    <PageFrame kind="tab">
      <Suspense fallback={<RememberedTopBar />}>
        <HomeTop />
      </Suspense>
      <Suspense fallback={<LoadingState />}>
        <HomeBody />
      </Suspense>
    </PageFrame>
  );
}

async function HomeTop() {
  await connection();
  const [me, exam, user] = await Promise.all([getMyProfile(), getMyExam(), apiUser()]);
  // Accounts set up before buddies existed pick one first ("누가 도와줄까요?").
  if (me && !isBuddyId((me.prefs as { buddy?: unknown }).buddy)) redirect("/setup/buddy");
  const examInfo = exam ? { name: exam.name, exam_date: exam.exam_date } : null;
  const streak = exam && user ? await getStreak(user) : null;
  return <RememberedTopBar info={{ school: me?.school ?? null, grade: me?.grade ?? null, exam: examInfo, streak }} />;
}

async function HomeBody() {
  // 홈 = 미리 깔아 둔 돌다리(공부 팩). 자료를 안 올려도, 계획을 안 짜도 바로 시작 (docs/pack-progress.md)
  await connection();
  const [user, profile, exam] = await Promise.all([apiUser(), getMyProfile(), getMyExam()]);
  const examDays = exam ? Math.round((Date.parse(exam.exam_date) - Date.parse(new Date().toISOString().slice(0, 10))) / 86_400_000) : null;
  // AI 어시스턴트가 "범위 아니야"로 뺀 팩은 안 보인다
  const hidden = new Set((profile?.prefs as { hidden?: string[] } | undefined)?.hidden ?? []);
  const [notes, projects] = user ? await Promise.all([noteCounts(user).catch(() => ({})), listProjects(user).catch(() => [])]) : [{}, []];
  return <PackPath packs={listPacks().filter((p) => !hidden.has(p.id))} notes={notes} projects={projects} examDays={examDays} plan={parsePlan((profile?.prefs as { plan?: unknown } | undefined)?.plan)} examDate={exam?.exam_date ?? null} />;
}

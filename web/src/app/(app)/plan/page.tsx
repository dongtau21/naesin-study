import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { parsePlan } from "@/lib/plan";
import { getMyProfile } from "@/lib/profile-server";
import { getMyExam } from "@/lib/server/exam";
import { listPacks } from "@/lib/server/packs";
import { listProjects } from "@/lib/server/projects";
import { apiUser } from "@/lib/server/session";
import { PlanScreen } from "./PlanScreen";

/** 📅 오늘 할 일: 홈의 한 줄을 누르면 오는 투두 화면 (오늘 할 돌 · 기억 지키기 · 다 끝내면 복습/내일 꺼 · 내 돌다리). */
export default function PlanPage() {
  return (
    <PageFrame kind="pushed" wide>
      <Suspense fallback={<LoadingState />}>
        <WithPlan />
      </Suspense>
    </PageFrame>
  );
}

async function WithPlan() {
  await connection();
  const [user, profile, exam] = await Promise.all([apiUser(), getMyProfile(), getMyExam()]);
  const hidden = new Set((profile?.prefs as { hidden?: string[] } | undefined)?.hidden ?? []);
  const projects = user ? await listProjects(user).catch(() => []) : [];
  const examDays = exam ? Math.round((Date.parse(exam.exam_date) - Date.parse(new Date().toISOString().slice(0, 10))) / 86_400_000) : null;
  return (
    <PlanScreen
      packs={listPacks().filter((p) => !hidden.has(p.id))}
      projects={projects}
      plan={parsePlan((profile?.prefs as { plan?: unknown } | undefined)?.plan)}
      examDate={exam?.exam_date ?? null}
      examDays={examDays}
    />
  );
}

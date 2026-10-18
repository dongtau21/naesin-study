import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isBuddyId } from "@/lib/buddies";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { RememberedTopBar } from "@/components/RememberedTopBar";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { getMyProfile } from "@/lib/profile-server";
import { getMyExam } from "@/lib/server/exam";
import { getMyMaterials } from "@/lib/server/materials";
import { homeMaterialState } from "@/lib/materials";
import { ReadingCard } from "@/components/ReadingCard";
import { apiUser } from "@/lib/server/session";
import { getTodayPlan, subjectsOutsideExam, todayStats } from "@/lib/server/today";
import { SUBJECTS } from "@/lib/setup";
import { getStreak } from "@/lib/server/records";
import { getCourse } from "@/lib/server/course";
import { parsePrefs } from "@/lib/prefs";
import { homeState } from "@/lib/todayView";
import { HomePath } from "./HomePath";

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
  const [exam, me] = await Promise.all([getMyExam(), apiUser()]);
  const [materials, plan] = await Promise.all([getMyMaterials(), exam && me ? getTodayPlan(me) : null]);
  const material = homeMaterialState(materials);
  const hasPlan = !!plan && plan.stones.length > 0;
  const stats = exam && me && !hasPlan && material.kind !== "none" ? await todayStats(me) : { ready: 0, toGenerate: 0 };
  const prefs = parsePrefs((await getMyProfile())?.prefs);
  const state = homeState({ hasExam: !!exam, material, plan, stats, wantsCheck: prefs.start === "placement" && !prefs.placed });

  switch (state.kind) {
    case "noexam":
      return (
        <EmptyState
          art="calendar"
          title="시험부터 등록해요"
          body="시험 날짜와 범위를 알려주면 AI가 오늘 할 공부를 정해줘요."
          action={{ label: "시험 등록하기", href: "/setup" }}
        />
      );
    case "nomaterials":
      return (
        <EmptyState
          art="upload"
          title="자료를 올려요"
          body="교과서·필기·기출을 올리면 AI가 읽고 시험까지의 길을 만들어요."
          action={{ label: "자료 올리기", href: "/materials/new" }}
        />
      );
    case "path":
      return <HomePath stones={plan!.stones} course={await getCourse(me!)} />;
    case "reading":
      return material.kind === "reading" ? (
        <ReadingCard id={material.id} title={material.title} progress={material.progress} total={material.total} />
      ) : null;
    case "plan":
      // the whole path is already there; today's stones appear on it once planned
      return <HomePath stones={[]} course={await getCourse(me!)} />;
    case "placement":
      return (
        <EmptyState
          art="ai"
          title="내 실력부터 확인해요"
          body="과목마다 3문제씩, 몇 분이면 돼요. 아는 건 건너뛰고 모르는 것부터 계획에 넣어요."
          action={{ label: "실력 확인하기", href: "/placement" }}
        />
      );
    case "prepare":
      return (
        <EmptyState
          art="ai"
          title="AI가 문제를 만들 차례예요"
          body={`읽은 개념 ${state.left}개로 문제를 만들어요. 다 만들면 오늘 계획을 짤 수 있어요.`}
          action={{ label: "문제 만들기", href: "/prepare" }}
        />
      );
    case "noconcepts": {
      // the usual cause: friends shared a subject that isn't in my exam yet
      const outside = me ? await subjectsOutsideExam(me) : [];
      if (outside.length) {
        const names = outside.map((o) => SUBJECTS.find((s) => s.id === o.subject)?.name ?? o.subject).join("·");
        return (
          <EmptyState
            art="calendar"
            title={`${names} 자료가 있는데 내 시험 과목엔 없어요`}
            body={`친구들이 올린 ${names} 개념 ${outside.reduce((n, o) => n + o.concepts, 0)}개가 기다려요. 시험 과목에 넣으면 바로 길이 생겨요.`}
            action={{ label: "시험 과목 고치기", href: "/setup/exam" }}
          />
        );
      }
      return (
        <EmptyState
          art="upload"
          title="공부할 개념을 못 찾았어요"
          body="시험 과목의 자료를 더 올리거나, 자료함에서 다시 읽혀 보세요."
          action={{ label: "자료함", href: "/materials" }}
        />
      );
    }
  }
}
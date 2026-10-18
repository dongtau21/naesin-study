import { connection } from "next/server";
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
  const [me, exam] = await Promise.all([getMyProfile(), getMyExam()]);
  const examInfo = exam ? { name: exam.name, exam_date: exam.exam_date } : null;
  return <RememberedTopBar info={{ school: me?.school ?? null, grade: me?.grade ?? null, exam: examInfo }} />;
}

async function HomeBody() {
  const exam = await getMyExam();
  if (!exam) {
    return (
      <EmptyState
        title="시험부터 등록해요"
        body="시험 날짜와 범위를 알려주면 AI가 오늘 할 공부를 정해줘요."
        action={{ label: "시험 등록하기", href: "/setup" }}
      />
    );
  }
  const state = homeMaterialState(await getMyMaterials());
  if (state.kind === "reading") return <ReadingCard id={state.id} title={state.title} progress={state.progress} total={state.total} />;
  if (state.kind === "none") {
    return (
      <EmptyState
        title="자료를 올려요"
        body="교과서·필기·기출을 올리면 AI가 읽고 시험까지의 길을 만들어요."
        action={{ label: "자료 올리기", href: "/materials/new" }}
      />
    );
  }
  return (
    <EmptyState
      title="곧 길이 생겨요"
      body="다음 업데이트에서 올린 자료로 시험까지의 돌다리 길을 만들어요."
      action={{ label: "자료함", href: "/materials" }}
    />
  );
}

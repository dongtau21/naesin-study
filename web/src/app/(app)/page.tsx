import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { TopBar } from "@/components/TopBar";
import { EmptyState } from "@/components/states/EmptyState";
import { getMyProfile } from "@/lib/profile-server";
import { getMyExam } from "@/lib/server/exam";
import { examSummary } from "@/lib/setup";

export default function HomePage() {
  return (
    <PageFrame kind="tab">
      <Suspense fallback={<TopBar />}>
        <HomeTop />
      </Suspense>
      <Suspense fallback={<EmptyState title="시험부터 등록해요" />}>
        <HomeBody />
      </Suspense>
    </PageFrame>
  );
}

async function HomeTop() {
  await connection();
  const [me, exam] = await Promise.all([getMyProfile(), getMyExam()]);
  return <TopBar school={me?.school} grade={me?.grade} exam={examSummary(exam, new Date())} />;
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
  return (
    <EmptyState
      title="시험 준비 끝"
      body="다음 업데이트에서 교과서와 필기를 올리면 AI가 시험까지의 길을 만들어요."
      action={{ label: "시험 바꾸기", href: "/setup/exam" }}
    />
  );
}

import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { TopBar } from "@/components/TopBar";
import { EmptyState } from "@/components/states/EmptyState";
import { getMyProfile } from "@/lib/profile-server";

export default function HomePage() {
  return (
    <PageFrame kind="tab">
      <Suspense fallback={<div style={{ minHeight: 56 }} />}>
        <HomeTop />
      </Suspense>
      <EmptyState
        title="시험부터 등록해요"
        body="시험 날짜와 범위를 알려주면 AI가 오늘 할 공부를 정해줘요."
        action={{ label: "시험 등록하기", href: "/setup" }}
      />
    </PageFrame>
  );
}

async function HomeTop() {
  const me = await getMyProfile();
  if (!me?.school || !me.grade) return <div style={{ minHeight: 56 }} />;
  return <TopBar school={me.school} grade={me.grade} />;
}

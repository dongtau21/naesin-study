"use client";

import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/states/EmptyState";
import { goBack } from "@/lib/nav";

export function BackHomeState() {
  const router = useRouter();
  return (
    <EmptyState
      title="처음 설정은 다음 업데이트에서 열려요"
      body="시험 날짜·과목·범위를 넣는 화면을 만들고 있어요."
      action={{ label: "홈으로", onClick: () => goBack(router) }}
    />
  );
}

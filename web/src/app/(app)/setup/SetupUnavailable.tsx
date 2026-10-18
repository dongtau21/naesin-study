"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/states/ErrorState";

export function SetupUnavailable() {
  const router = useRouter();
  return <ErrorState title="설정을 불러오지 못했어요" onRetry={() => router.refresh()} />;
}

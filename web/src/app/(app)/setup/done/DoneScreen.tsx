"use client";

import { useRouter } from "next/navigation";
import { addTransitionType, startTransition } from "react";
import { SetupFrame } from "@/components/SetupFrame";
import styles from "../setup.module.css";

export function DoneScreen() {
  const router = useRouter();
  function home() {
    startTransition(() => {
      addTransitionType("nav-back");
      router.refresh();
      router.replace("/");
    });
  }
  return (
    <SetupFrame step="done" title="준비 끝!" action={{ label: "홈으로", onClick: home }}>
      <p className={styles.lead}>다음 업데이트에서 교과서와 필기를 올리면 AI가 시험까지의 길을 만들어요.</p>
    </SetupFrame>
  );
}

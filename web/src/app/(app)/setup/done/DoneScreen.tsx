"use client";

import { useRouter } from "next/navigation";
import { addTransitionType, startTransition } from "react";
import { MascotSays, useBuddyLine } from "@/components/Mascot";
import { SetupFrame } from "@/components/SetupFrame";
import styles from "../setup.module.css";

export function DoneScreen() {
  const router = useRouter();
  const cheer = useBuddyLine("cheer");
  function home() {
    startTransition(() => {
      addTransitionType("nav-back");
      router.refresh();
      router.replace("/");
    });
  }
  return (
    <SetupFrame step="done" title="준비 끝!" action={{ label: "홈으로", onClick: home }}>
      <div className={styles.buddyGap}>
        <MascotSays mood="cheer">{cheer}</MascotSays>
      </div>
      <p className={styles.lead}>이제 교과서·필기·기출을 올리면 AI가 읽고 시험까지의 돌다리 길을 만들어요.</p>
    </SetupFrame>
  );
}

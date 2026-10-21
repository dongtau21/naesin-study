"use client";

import { useRouter } from "next/navigation";
import { goBack } from "@/lib/nav";
import type { PlanPrefs } from "@/lib/plan";
import type { PackSummary } from "@/lib/server/packs";
import type { ProjectSummary } from "@/lib/server/projects";
import { MyPaths, OPEN_PLAN, TodayPlan, usePackProgress } from "../DailyPlan";
import styles from "../plan.module.css";
import base from "../settings/settings.module.css";

/** 오늘 할 일 화면: 투두 목록 하나에 집중 (홈은 돌다리만 깔끔하게). */
export function PlanScreen({ packs, projects, plan, examDate, examDays }: { packs: PackSummary[]; projects: ProjectSummary[]; plan: PlanPrefs | null; examDate: string | null; examDays: number | null }) {
  const router = useRouter();
  const { ready, isDone } = usePackProgress(packs);
  return (
    <div className={`${base.screen} ${styles.screen}`}>
      <header className={base.header}>
        <button type="button" className={base.back} aria-label="뒤로" onClick={() => goBack(router)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1 className={base.title}>오늘 할 일</h1>
        {plan && (
          <button type="button" className={styles.change} onClick={() => window.dispatchEvent(new Event(OPEN_PLAN))} aria-haspopup="dialog">
            분량 바꾸기
          </button>
        )}
      </header>
      <div className={styles.cols}>
        <TodayPlan packs={packs} isDone={isDone} ready={ready} projects={projects} plan={plan} examDate={examDate} />
        <MyPaths projects={projects} examDays={examDays} />
      </div>
    </div>
  );
}

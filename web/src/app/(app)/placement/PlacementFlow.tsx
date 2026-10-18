"use client";

import { useState } from "react";
import { MascotSays } from "@/components/Mascot";
import { SetupFrame } from "@/components/SetupFrame";
import type { LessonQuestion } from "@/lib/lesson";
import type { Stone } from "@/lib/planner";
import { LessonScreen } from "../lesson/[id]/LessonScreen";
import styles from "./placement.module.css";

/** 내 실력 확인: the buddy explains, then a short check (no repeats) that marks known concepts. */
export function PlacementFlow({ questions, subjects }: { questions: LessonQuestion[]; subjects: number }) {
  const [started, setStarted] = useState(false);
  const stone: Stone = {
    id: "placement",
    stage: "practice",
    subject: "english",
    title: "내 실력 확인",
    concept_ids: [...new Set(questions.map((q) => q.concept_id))],
    question_ids: questions.map((q) => q.id),
    status: "todo",
  };
  if (started) return <LessonScreen stone={stone} questions={questions} finishUrl="/api/placement/finish" doneTitle="실력 확인 끝!" check />;
  return (
    <SetupFrame progress={0} progressLabel="내 실력 확인" title="내 실력부터 볼게요" action={{ label: "시작", onClick: () => setStarted(true) }}>
      <div className={styles.buddy}>
        <MascotSays mood="think">실력을 볼게! 모르면 모른다고 해도 돼.</MascotSays>
      </div>
      <p className={styles.lead}>
        과목마다 범위 앞·중간·뒤에서 3문제씩, 모두 {questions.length}문제{subjects > 1 ? ` (${subjects}과목)` : ""}예요. 맞힌 개념은 계획에서 건너뛰고, 틀린 개념부터 먼저 해요.
      </p>
      <p className={styles.note}>중간에 그만둬도 푼 데까지는 반영돼요.</p>
    </SetupFrame>
  );
}

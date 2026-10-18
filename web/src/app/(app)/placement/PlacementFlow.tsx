"use client";

import { useState } from "react";
import { MascotSays } from "@/components/Mascot";
import { SetupFrame } from "@/components/SetupFrame";
import type { LessonQuestion } from "@/lib/lesson";
import type { Stone } from "@/lib/planner";
import { LessonScreen } from "../lesson/[id]/LessonScreen";
import styles from "./placement.module.css";

/** 내 실력 확인: the buddy explains, then a short check (no repeats) that marks known concepts. */
/** `again`: opened from settings after a check was already done (results replace the old ones). */
export function PlacementFlow({
  questions,
  easier = {},
  subjects,
  again = false,
}: {
  questions: LessonQuestion[];
  /** the easier question to swap in after a miss (적응형) */
  easier?: Record<string, LessonQuestion>;
  subjects: number;
  again?: boolean;
}) {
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
  if (started) return <LessonScreen stone={stone} questions={questions} finishUrl="/api/placement/finish" doneTitle="실력 확인 끝!" check easier={easier} />;
  return (
    <SetupFrame progress={0} progressLabel="내 실력 확인" title={again ? "실력을 다시 볼게요" : "내 실력부터 볼게요"} action={{ label: "시작", onClick: () => setStarted(true) }}>
      <div className={styles.buddy}>
        <MascotSays mood="think">실력을 볼게! 모르면 모른다고 해도 돼.</MascotSays>
      </div>
      <p className={styles.lead}>
        과목마다 시험 범위 전체에서 고르게 최대 10문제, 모두 {questions.length}문제{subjects > 1 ? ` (${subjects}과목)` : ""}예요. 맞히면 어려운 문제, 틀리면 쉬운 문제가 이어져서 진짜 수준을 찾아요. 맞힌 개념은 건너뛰고 틀린 개념부터 공부해요.
      </p>
      <p className={styles.note}>{again ? "아는 개념이어도 틀리면 다시 공부 목록에 넣어요. " : ""}중간에 그만둬도 푼 데까지는 반영돼요.</p>
    </SetupFrame>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { addTransitionType, startTransition, useLayoutEffect, useState, type CSSProperties } from "react";
import { MascotSays, useBuddyLine } from "@/components/Mascot";
import { SetupFrame } from "@/components/SetupFrame";
import { StoneList } from "@/components/StoneList";
import { CONDITION_MINUTES, CONDITION_NAMES, type Stone } from "@/lib/planner";
import { CONDITION_COLORS, planMinutes } from "@/lib/todayView";
import { SUBJECTS } from "@/lib/setup";
import type { PlanNote } from "@/lib/server/today";
import styles from "./today.module.css";


/**
 * 인트로 → 컨디션 레버, one route. Plans for all five lever positions come with the page,
 * so dragging the lever never waits for the server. `preview` never saves (screen gallery).
 */
export function TodayFlow({
  plans,
  notes = [],
  toGenerate = 0,
  startCondition = 2,
  initialStep = "intro",
  preview,
}: {
  plans: Stone[][];
  /** subjects made harder/easier from last week's accuracy */
  notes?: PlanNote[];
  /** Concepts still waiting for questions (decides where the empty state sends you). */
  toGenerate?: number;
  /** Where the lever starts (from the study habit). */
  startCondition?: number;
  initialStep?: "intro" | "lever";
  preview?: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState(initialStep);
  const [condition, setCondition] = useState(startCondition);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const stones = plans[condition] ?? [];
  const hello = useBuddyLine("hello");

  // Next keeps this screen alive in the background; when it is hidden, start over next time.
  useLayoutEffect(
    () => () => {
      setStep(initialStep);
      setSaving(false);
      setFailed(false);
    },
    [initialStep],
  );

  if (step === "intro") {
    const today = plans[startCondition] ?? [];
    if (today.length === 0) {
      // Questions still to make → go make them. Otherwise say why, without bouncing between screens.
      return toGenerate > 0 ? (
        <SetupFrame
          progress={50}
          progressLabel="오늘 계획"
          title="아직 풀 문제가 없어요"
          action={{ label: "문제 만들기", onClick: () => router.replace("/prepare") }}
        >
          <p className={styles.lead}>AI가 올린 자료로 문제를 먼저 만들어야 해요.</p>
        </SetupFrame>
      ) : (
        <SetupFrame
          progress={50}
          progressLabel="오늘 계획"
          title="오늘 풀 문제가 없어요"
          action={{ label: "자료함 보기", onClick: () => router.replace("/materials") }}
        >
          <p className={styles.lead}>확실한 문제가 충분히 나오지 않았어요. 시험 과목 자료를 더 올리거나 더 선명한 사진으로 다시 올려 주세요.</p>
        </SetupFrame>
      );
    }
    return (
      <SetupFrame
        progress={50}
        progressLabel="오늘 계획"
        title={
          <>
            오늘은 <span className={styles.minutes}>{planMinutes(today)}분</span>이면 돼요
          </>
        }
        action={{ label: "시작하기", onClick: () => setStep("lever") }}
      >
        <div className={styles.buddy}>
          <MascotSays mood="cheer">{hello}</MascotSays>
        </div>
        <p className={styles.lead}>올린 자료로 짠 오늘 할 일이에요. 다음 화면에서 컨디션에 맞게 늘리거나 줄여요.</p>
        {notes.length > 0 && (
          <ul className={styles.notes}>
            {notes.map((n) => {
              const s = SUBJECTS.find((x) => x.id === n.subject);
              return (
                <li key={n.subject} data-adjust={n.adjust} style={{ "--c": s?.color } as CSSProperties}>
                  <b>{s?.name}</b> 이번 주 정답률 {n.accuracy}% · {n.adjust === "harder" ? "개념 설명은 건너뛰고 어려운 문제부터 해요" : "한 개념씩, 개념 익히기부터 천천히 다시 해요"}
                </li>
              );
            })}
          </ul>
        )}
        <StoneList stones={today} />
      </SetupFrame>
    );
  }

  async function save() {
    if (saving || preview) return;
    setSaving(true);
    setFailed(false);
    try {
      const res = await fetch("/api/today", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ condition }),
      });
      const body = (await res.json()) as { ok: boolean };
      if (!body.ok) throw new Error("save");
      // Home shows the new path; replacing keeps the lever out of history.
      startTransition(() => {
        addTransitionType("nav-back");
        router.refresh(); // saved: drop cached screens so home shows the new path
        router.replace("/");
      });
    } catch {
      setSaving(false);
      setFailed(true);
    }
  }

  return (
    <SetupFrame
      progress={100}
      progressLabel="오늘 계획"
      onBack={() => setStep("intro")}
      title="오늘 컨디션은 어때요?"
      action={{ label: "이걸로 할게요", onClick: save, busy: saving, disabled: stones.length === 0 }}
    >
      <div className={styles.lever} style={{ "--face": CONDITION_COLORS[condition] } as CSSProperties}>
        <Face condition={condition} />
        <p className={styles.mood} aria-live="polite">
          {CONDITION_NAMES[condition]} · <b>{planMinutes(stones) || CONDITION_MINUTES[condition]}분</b>
        </p>
        <input
          className={styles.slider}
          type="range"
          min={0}
          max={4}
          step={1}
          value={condition}
          aria-label="오늘 컨디션"
          aria-valuetext={`${CONDITION_NAMES[condition]}, ${CONDITION_MINUTES[condition]}분`}
          style={{ "--p": `${condition * 25}%` } as CSSProperties}
          onChange={(e) => setCondition(Number(e.target.value))}
        />
        <div className={styles.ends} aria-hidden="true">
          <span>방전</span>
          <span>쌩쌩</span>
        </div>
      </div>
      <p className={styles.count}>오늘 할 일 {stones.length}개</p>
      <StoneList stones={stones} />
      {failed && (
        <p className={styles.error} role="alert">
          저장하지 못했어요. 다시 눌러 주세요.
        </p>
      )}
    </SetupFrame>
  );
}

const MOUTHS = [
  "M34 70 Q48 58 62 70", // 방전
  "M34 68 Q48 62 62 68",
  "M35 66 L61 66",
  "M34 63 Q48 72 62 63",
  "M32 60 Q48 78 64 60", // 쌩쌩
];

/** A round face that turns from red and sad to green and grinning; pops on every change. */
function Face({ condition }: { condition: number }) {
  return (
    <svg key={condition} className={styles.face} viewBox="0 0 96 96" aria-hidden="true">
      <circle cx="48" cy="48" r="44" fill="var(--face)" />
      <circle cx="34" cy="42" r="5" fill="#fff" />
      <circle cx="62" cy="42" r="5" fill="#fff" />
      <path d={MOUTHS[condition]} fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

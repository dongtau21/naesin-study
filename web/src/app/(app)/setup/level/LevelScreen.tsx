"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type CSSProperties } from "react";
import { MascotSays, useBuddyLine } from "@/components/Mascot";
import { SetupFrame } from "@/components/SetupFrame";
import { HABITS, LEVELS, STARTS, type Habit, type Start, type SubjectLevel } from "@/lib/levels";
import { goForward } from "@/lib/nav";
import { SUBJECTS, type SubjectId } from "@/lib/setup";
import { postJson, SAVE_FAILED } from "@/lib/setupClient";
import { topic } from "@/lib/materials";
import styles from "./level.module.css";

type Answers = Record<string, { level: number | null; last: number | null; target: number | null }>;

/**
 * 내 상태 survey, Duolingo-onboarding style: the buddy asks, one question per screen.
 * 과목마다 실력 → 지난·목표 등급 → 공부 습관 → 시작점.
 */
export function LevelScreen({ subjects, scale }: { subjects: SubjectId[]; scale: number }) {
  const router = useRouter();
  const steps = [...subjects.map((s) => ({ kind: "level" as const, subject: s })), { kind: "grades" as const }, { kind: "habit" as const }, { kind: "start" as const }];
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answers>(() => Object.fromEntries(subjects.map((s) => [s, { level: null, last: null, target: null }])));
  const [habit, setHabit] = useState<Habit | null>(null);
  const [start, setStart] = useState<Start | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const sending = useRef(false);
  const lines = { level: useBuddyLine("level"), survey: useBuddyLine("survey"), cheer: useBuddyLine("cheer") };

  const step = steps[i];
  const progress = Math.round(((i + 1) / (steps.length + 1)) * 100);
  const back = i > 0 ? () => setI(i - 1) : undefined;
  const next = () => setI(i + 1);
  const set = (s: string, patch: Partial<Answers[string]>) => setAnswers((a) => ({ ...a, [s]: { ...a[s], ...patch } }));

  async function save() {
    if (!habit || !start || sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailed(false);
    const levels: SubjectLevel[] = subjects.map((s) => ({ subject: s, level: answers[s].level ?? 2, last_grade: answers[s].last, target_grade: answers[s].target }));
    const res = await postJson<{ ok: boolean }>("/api/setup/levels", { levels, habit, start });
    if (res.ok) {
      router.refresh();
      goForward(router, "/setup/done");
      return;
    }
    sending.current = false;
    setBusy(false);
    setFailed(true);
  }

  if (step.kind === "level") {
    const name = SUBJECTS.find((x) => x.id === step.subject)!.name;
    const value = answers[step.subject].level;
    return (
      <SetupFrame progress={progress} progressLabel="내 상태" onBack={back} title={`${topic(name)} 어느 정도예요?`} action={{ label: "계속", onClick: next, disabled: value === null }}>
        <div className={styles.buddy}>
          <MascotSays mood={i === 0 ? "happy" : "think"}>{i === 0 ? lines.survey : lines.level}</MascotSays>
        </div>
        <div className={styles.list} role="radiogroup" aria-label={`${name} 실력`}>
          {LEVELS.map((label, n) => (
            <button key={label} type="button" role="radio" aria-checked={value === n} className={styles.card} onClick={() => set(step.subject, { level: n })}>
              <Bars filled={n + 1} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </SetupFrame>
    );
  }

  if (step.kind === "grades") {
    return (
      <SetupFrame progress={progress} progressLabel="내 상태" onBack={back} title="등급도 알려줄래요?" action={{ label: "계속", onClick: next }}>
        <p className={styles.lead}>모르면 비워둬도 돼요. 목표가 높은 과목은 어려운 문제를 더 넣어요.</p>
        {subjects.map((s) => {
          const subject = SUBJECTS.find((x) => x.id === s)!;
          return (
            <section key={s} className={styles.subject} style={{ "--c": subject.color } as CSSProperties}>
              <h2>{subject.name}</h2>
              <GradeRow label="지난 시험" scale={scale} value={answers[s].last} onPick={(g) => set(s, { last: g })} allowUnknown />
              <GradeRow label="이번 목표" scale={scale} value={answers[s].target} onPick={(g) => set(s, { target: g })} />
            </section>
          );
        })}
      </SetupFrame>
    );
  }

  if (step.kind === "habit") {
    return (
      <SetupFrame progress={progress} progressLabel="내 상태" onBack={back} title="평소에 공부는 어떻게 해요?" action={{ label: "계속", onClick: next, disabled: !habit }}>
        <div className={styles.list} role="radiogroup" aria-label="공부 습관">
          {HABITS.map((h) => (
            <button key={h.id} type="button" role="radio" aria-checked={habit === h.id} className={styles.card} onClick={() => setHabit(h.id)}>
              <span className={styles.text}>
                <b>{h.label}</b>
                <small>{h.note}</small>
              </span>
            </button>
          ))}
        </div>
      </SetupFrame>
    );
  }

  return (
    <SetupFrame progress={progress} progressLabel="내 상태" onBack={back} title="어디서부터 시작할까요?" action={{ label: "이걸로 시작", onClick: save, disabled: !start, busy }}>
      <div className={styles.buddy}>
        <MascotSays mood="cheer">{lines.cheer}</MascotSays>
      </div>
      <div className={styles.list} role="radiogroup" aria-label="시작점">
        {STARTS.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={start === s.id} className={`${styles.card} ${styles.big}`} onClick={() => setStart(s.id)}>
            {s.id === "basics" ? <BookIcon /> : <CompassIcon />}
            <span className={styles.text}>
              <b>{s.label}</b>
              <small>{s.note}</small>
            </span>
            {s.id === "placement" && <em className={styles.badge}>추천</em>}
          </button>
        ))}
      </div>
      {failed && (
        <p className={styles.error} role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </SetupFrame>
  );
}

function GradeRow({ label, scale, value, onPick, allowUnknown }: { label: string; scale: number; value: number | null; onPick: (g: number | null) => void; allowUnknown?: boolean }) {
  return (
    <div className={styles.row}>
      <span className={styles.rowLabel}>{label}</span>
      <div className={styles.chips} role="radiogroup" aria-label={label}>
        {Array.from({ length: scale }, (_, n) => n + 1).map((g) => (
          <button key={g} type="button" role="radio" aria-checked={value === g} className={styles.chip} onClick={() => onPick(value === g ? null : g)}>
            {g}
          </button>
        ))}
        {allowUnknown && (
          <button type="button" role="radio" aria-checked={value === null} className={`${styles.chip} ${styles.wide}`} onClick={() => onPick(null)}>
            몰라요
          </button>
        )}
      </div>
    </div>
  );
}

/** Duolingo's signal bars: how many are filled = how well it's going. */
function Bars({ filled }: { filled: number }) {
  return (
    <svg className={styles.bars} viewBox="0 0 30 24" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((n) => (
        <rect key={n} x={n * 6} y={20 - (n + 1) * 4} width="4" height={(n + 1) * 4} rx="1.5" data-on={n < filled || undefined} />
      ))}
    </svg>
  );
}

function BookIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="10" y="6" width="28" height="36" rx="4" fill="#FFC800" />
      <rect x="32" y="8" width="4" height="32" rx="1" fill="#fff" />
      <path d="M16 6h6v10l-3-2-3 2z" fill="#FF4B4B" />
      <text x="21" y="34" textAnchor="middle" fontSize="16" fontWeight="800" fill="#B8860B" fontFamily="inherit">
        1
      </text>
    </svg>
  );
}

function CompassIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="19" fill="#fff" stroke="#1CB0F6" strokeWidth="5" />
      <path d="M31 17l-5 9-9 5 5-9z" fill="#FF4B4B" />
      <path d="M17 31l5-9 4 4z" fill="#AFAFAF" />
    </svg>
  );
}

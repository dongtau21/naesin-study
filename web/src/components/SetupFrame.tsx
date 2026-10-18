"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/Button";
import { useKeyboardInset } from "@/lib/keyboard";
import { goBack } from "@/lib/nav";
import { SETUP_STEPS, type SetupStep } from "@/lib/setup";
import styles from "./SetupFrame.module.css";

type Action = { label: string; onClick: () => void; disabled?: boolean; busy?: boolean };

/** Toss-style setup page: thin progress bar, one big question, one button pinned above the keyboard. */
export function SetupFrame({
  step,
  title,
  children,
  action,
  secondary,
  onBack,
  progress: progressOverride,
  progressLabel = "설정 진행",
}: {
  progressLabel?: string;
  onBack?: () => void;
  /** Setup steps fill the bar from their position; other flows (uploads) pass progress directly. */
  step?: SetupStep;
  progress?: number;
  title: ReactNode;
  children?: ReactNode;
  action: Action;
  secondary?: ReactNode;
}) {
  const router = useRouter();
  useKeyboardInset();
  const progress = progressOverride ?? (step ? Math.round(((SETUP_STEPS.indexOf(step) + 1) / SETUP_STEPS.length) * 100) : 0);

  return (
    <div className={styles.screen}>
      <header className={styles.head}>
        <button type="button" className={styles.back} aria-label="뒤로" onClick={() => (onBack ? onBack() : goBack(router))}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label={progressLabel}>
          <i style={{ width: `${progress}%` }} />
        </div>
      </header>
      <div className={styles.body}>
        <h1 className={styles.title}>{title}</h1>
        {children}
      </div>
      <div className={styles.actions}>
        {secondary}
        <Button variant="primary" onClick={action.onClick} disabled={action.disabled} busy={action.busy}>
          {action.label}
        </Button>
      </div>
    </div>
  );
}

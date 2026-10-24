"use client";

import { createPortal } from "react-dom";
import styles from "./RestTicket.module.css";

/** 이어서 할까요 (시안 10-24 #7): 공부 화면에서 10분 넘게 나갔다 오면 위에 뜨는 시트. 공부 화면 자체는 그대로. */
export function ResumeSheet({ minutes, where, progress, onResume, onStop }: { minutes: number; where: string; progress: number; onResume: () => void; onStop: () => void }) {
  const sheet = (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="이어서 할까요">
      <div className={styles.sheet}>
        <b className={styles.sheetTitle}>이어서 할까요?</b>
        <p className={styles.sheetBody}>
          <b>{where}</b>에서 멈췄어요 ({progress}%).
          <br />
          {minutes}분 쉬다 왔어요 — 쉰 시간은 공부 시간에 안 들어가요.
        </p>
        <button type="button" className={styles.primary} onClick={onResume}>
          이어서 하기
        </button>
        <button type="button" className={styles.secondary} onClick={onStop}>
          오늘은 여기까지
        </button>
      </div>
    </div>
  );
  return typeof document === "undefined" ? sheet : createPortal(sheet, document.body);
}

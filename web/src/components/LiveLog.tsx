"use client";

import { useEffect, useState } from "react";
import styles from "./LiveLog.module.css";

/** Seconds since `since` (0 when unknown), ticking once a second. */
export function useSeconds(since: number) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return since && now > since ? Math.round((now - since) / 1000) : 0;
}

/**
 * The "thinking…" log of a long AI job: what's done ✓, what's happening now (spinner, seconds, what it's doing),
 * what's next ○, time left, and the newest things found.
 */
export function LiveLog({
  done,
  doing,
  detail,
  secs,
  next,
  eta,
  chips,
}: {
  done?: string | null;
  doing: string;
  detail?: string;
  secs?: number;
  next?: string | null;
  eta?: string | null;
  chips?: string[];
}) {
  return (
    <div className={styles.live} aria-live="polite">
      {done && (
        <p className={styles.step}>
          <span className={styles.done} aria-hidden>
            ✓
          </span>
          {done}
        </p>
      )}
      <div className={styles.step}>
        <span className={styles.spin} aria-hidden />
        <div>
          <b>
            {doing}
            <span className={styles.dots} aria-hidden />
          </b>
          <span className={styles.sec}>{secs ? ` ${secs}초` : ""}</span>
          {detail && <p className={styles.phase}>{detail}</p>}
        </div>
      </div>
      {next && (
        <p className={`${styles.step} ${styles.next}`}>
          <span className={styles.wait} aria-hidden>
            ○
          </span>
          {next}
        </p>
      )}
      {eta && <p className={styles.eta}>{eta}</p>}
      {chips && chips.length > 0 && (
        <ul className={styles.chips}>
          {chips.map((c, i) => (
            <li key={`${c}-${i}`}>{c}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What the screen says while a failed step is being handled by itself. */
export function waitingLine(kind: "retry" | "rate" | "busy" | null, retry: number, left: number): { doing: string; detail: string } | null {
  if (kind === "rate") return { doing: `AI가 1분 한도에 걸려서 쉬는 중 · ${left}초 뒤 이어서`, detail: "하루 한도랑은 달라요. 기다리면 알아서 다시 해요." };
  if (kind === "retry") return { doing: `AI 답이 끊겨서 다시 부르는 중 (${retry}/2)`, detail: "화면이 꺼졌거나 AI가 느렸어요. 해 둔 건 그대로 있어요." };
  if (kind === "busy") return { doing: "아까 시작한 작업을 마무리하는 중", detail: "나갔다 오기 전에 보낸 부분이에요. 끝나면 바로 이어서 해요." };
  return null;
}

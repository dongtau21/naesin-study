"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import chiikawa from "@/assets/buddies/chiikawa/happy.png";
import styles from "./Splash.module.css";

const SHOW_MS = 1500;
const LEAVE_MS = 380;
const KEY = "splash-shown";

function shownThisLaunch() {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Graduation cap, same as the app icon. */
function Cap() {
  return (
    <svg viewBox="0 0 200 120" aria-hidden="true">
      <path d="M100 8 L192 44 L100 80 L8 44 Z" fill="#2F2F35" stroke="#fff" strokeWidth="7" strokeLinejoin="round" />
      <path d="M48 62 V92 Q100 116 152 92 V62 L100 82 Z" fill="#2F2F35" stroke="#fff" strokeWidth="7" strokeLinejoin="round" />
      <path d="M168 50 V96" stroke="#FFC800" strokeWidth="8" strokeLinecap="round" />
      <circle cx="168" cy="100" r="10" fill="#FFC800" />
    </svg>
  );
}

/**
 * The launch screen, Duolingo-style, once per app launch: the icon's pink, Chiikawa bounces up,
 * the cap drops onto its head with a sparkle, the name appears, then the whole screen zooms away.
 */
export function Splash() {
  // Server and first client render agree on "show" (no hydration mismatch); the effect decides.
  const [phase, setPhase] = useState<"show" | "leave" | "gone">("show");

  useEffect(() => {
    if (shownThisLaunch()) {
      const skip = setTimeout(() => setPhase("gone"), 0);
      return () => clearTimeout(skip);
    }
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      // Private mode: show it every time, harmless.
    }
    const leave = setTimeout(() => setPhase("leave"), SHOW_MS);
    const gone = setTimeout(() => setPhase("gone"), SHOW_MS + LEAVE_MS);
    return () => {
      clearTimeout(leave);
      clearTimeout(gone);
    };
  }, []);

  if (phase === "gone") return null;
  return (
    <div className={phase === "leave" ? `${styles.splash} ${styles.leave}` : styles.splash} data-testid="splash" aria-hidden="true">
      <div className={styles.stage}>
        <span className={styles.cap}>
          <Cap />
        </span>
        <Image src={chiikawa} alt="" width={220} height={220} priority className={styles.buddy} draggable={false} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <i key={i} className={styles.spark} style={{ "--i": i } as React.CSSProperties} />
        ))}
      </div>
      <p className={styles.name}>경성을 명문고로</p>
    </div>
  );
}

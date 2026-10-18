"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import chiikawa from "@/assets/buddies/chiikawa/happy.png";
import { examSummary } from "@/lib/setup";
import styles from "./Splash.module.css";

const FUN = [
  "치이카와 학사모 씌우는 중…",
  "하치와레가 형광펜 찾는 중…",
  "우사기가 야하! 외치는 중…",
  "모몽가 달래는 중…",
  "내일 급식 몰래 보는 중…",
  "교과서 먼지 터는 중…",
  "기출 문제 몰래 넘겨보는 중…",
  "오늘 돌다리 놓는 중…",
  "선생님 강조한 거 다시 보는 중…",
  "졸음 쫓는 중…",
];

/** What the launch screen says, real things first (from what the app remembered last time), then jokes. */
export function splashLines(seed: number): string[] {
  const real: string[] = [];
  try {
    const raw = localStorage.getItem("topbar:v1");
    const info = raw ? (JSON.parse(raw) as { school?: string | null; grade?: number | null; exam?: { name: string; exam_date: string } | null; streak?: { count: number } | null }) : null;
    if (info?.school && info.grade) real.push(`${info.school.replace(/s*고등학교$/, "고")} ${info.grade}학년 교실 들어가는 중…`);
    const exam = info?.exam ? examSummary(info.exam, new Date()) : null;
    if (exam) real.push(`${exam.name.split(" ").pop()} ${exam.dday === 0 ? "D-day" : `D-${exam.dday}`} 세는 중…`);
    if (info?.streak?.count) real.push(`${info.streak.count}일 연속 불꽃 확인하는 중…`);
  } catch {
    // nothing remembered: jokes only
  }
  const fun = [...FUN].sort((a, b) => ((a.length * 31 + seed) % 7) - ((b.length * 31 + seed) % 7));
  return [...real.slice(0, 2), ...fun].slice(0, LINES);
}

const LINE_MS = 700;
const LINES = 4;
const SHOW_MS = LINE_MS * LINES;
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
  const [lines, setLines] = useState<string[]>(["교실 문 여는 중…"]);
  const [line, setLine] = useState(0);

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
    document.documentElement.dataset.splash = "1";
    const start = setTimeout(() => setLines(splashLines(Date.now() % 997)), 0);
    const ticks = Array.from({ length: LINES - 1 }, (_, i) => setTimeout(() => setLine(i + 1), LINE_MS * (i + 1)));
    const leave = setTimeout(() => {
      setPhase("leave");
      delete document.documentElement.dataset.splash;
    }, SHOW_MS);
    const gone = setTimeout(() => setPhase("gone"), SHOW_MS + LEAVE_MS);
    return () => {
      [start, leave, gone, ...ticks].forEach(clearTimeout);
      delete document.documentElement.dataset.splash;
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
      <p key={line} className={styles.status}>
        {lines[Math.min(line, lines.length - 1)]}
      </p>
    </div>
  );
}

"use client";

import { useEffect, useId, type CSSProperties } from "react";
import { MascotSays, useBuddyLine } from "@/components/Mascot";
import { Button } from "@/components/Button";
import { playStreak } from "@/lib/sound";
import { FLAME_COLORS } from "@/lib/shop";
import type { WeekDay } from "@/lib/streak";
import styles from "./Streak.module.css";

/** Duolingo-style flame: lit (orange) once today counts, grey until then. tint = 상점에서 산 불꽃 색 (id) */
export function Flame({ lit, size = 24, tint }: { lit: boolean; size?: number; tint?: string }) {
  const c = tint ? FLAME_COLORS[tint] : undefined;
  const gid = useId();
  const style = c === "rainbow" ? ({ "--flame": `url(#${gid})`, "--flame-in": "#fff6b0" } as CSSProperties) : c ? ({ "--flame": c.outer, "--flame-in": c.inner } as CSSProperties) : undefined;
  return (
    <svg className={styles.flame} data-lit={lit || undefined} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={style}>
      {c === "rainbow" && (
        <defs>
          <linearGradient id={gid} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#ff4b4b" />
            <stop offset="0.3" stopColor="#ff9600" />
            <stop offset="0.55" stopColor="#58cc02" />
            <stop offset="0.8" stopColor="#1cb0f6" />
            <stop offset="1" stopColor="#ce82ff" />
          </linearGradient>
        </defs>
      )}
      <path
        className={styles.outer}
        d="M12 2.5c.6 3.2-1.4 4.9-3 6.9-1.5 1.8-2.6 3.5-2.6 5.8A5.6 5.6 0 0 0 12 21a5.6 5.6 0 0 0 5.6-5.8c0-2.3-1-4.3-2.2-5.8-.4 1.3-1.1 2.2-2 2.6.6-3.4-.2-6.6-1.4-9.5z"
      />
      <path className={styles.inner} d="M12 13c.3 1.4-.7 2.1-1.3 2.9-.4.5-.6 1-.6 1.6a1.9 1.9 0 0 0 3.8 0c0-1.5-.8-3.2-1.9-4.5z" />
    </svg>
  );
}

/** 월~일 dots: done days are filled, today waits with a dashed ring. */
export function WeekDots({ week }: { week: WeekDay[] }) {
  return (
    <ol className={styles.week} aria-label="이번 주">
      {week.map((d) => (
        <li key={d.date} data-mark={d.future ? "future" : d.mark} data-today={d.today || undefined}>
          <span className={styles.dot} aria-hidden="true">
            {d.mark === "rest" && <i className={styles.ticket}>🎫</i>}
            {d.mark === "complete" && (
              <svg viewBox="0 0 24 24">
                <path d="M6 12.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </span>
          <span className={styles.day}>{d.label}</span>
          <span className="sr-only">{d.future ? "" : d.mark === "complete" ? "완주" : d.mark === "kept" ? "연속" : d.mark === "rest" ? "휴식권" : d.mark === "some" ? "조금" : "쉼"}</span>
        </li>
      ))}
    </ol>
  );
}

export type StreakNews = { count: number; week: WeekDay[]; justKept: boolean; justCompleted: boolean };

/** After a lesson: the streak just grew (15분) and/or today's stones are all done (완주). */
export function StreakCelebration({ news, onDone }: { news: StreakNews; onDone: () => void }) {
  const streakLine = useBuddyLine("streak");
  const completeLine = useBuddyLine("complete");
  useEffect(() => playStreak(), []);

  // the big number says how many; the title says what it is
  const title = news.justKept ? (news.justCompleted ? "일 연속 · 오늘 완주!" : "일 연속 달성!") : "오늘 완주!";
  const sub = news.justKept
    ? news.justCompleted
      ? "15분을 넘기고, 오늘 돌다리까지 전부 건넜어요."
      : news.count === 1
        ? "15분 공부 달성! 내일도 하면 불꽃이 이어져요."
        : "15분 공부 달성! 불꽃이 이어졌어요."
    : "오늘 계획한 돌다리를 전부 건넜어요.";

  return (
    <div className={styles.celebrate}>
      <div className={styles.hero}>
        <span className={styles.big}>
          <Flame lit size={120} />
        </span>
        <b className={styles.count}>{news.justKept ? news.count : "✓"}</b>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.sub}>{sub}</p>
        <WeekDots week={news.week} />
      </div>
      <MascotSays mood={news.justCompleted ? "wow" : "cheer"}>{news.justCompleted ? completeLine : streakLine}</MascotSays>
      <div className={styles.footer}>
        <Button variant="primary" onClick={onDone}>
          계속
        </Button>
      </div>
    </div>
  );
}

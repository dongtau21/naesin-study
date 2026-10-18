"use client";

import type { CSSProperties } from "react";
import { buttonClassName } from "@/components/Button";
import { MascotSays, useBuddyLine } from "@/components/Mascot";
import { PushLink } from "@/components/PushLink";
import { Flame, WeekDots } from "@/components/Streak";
import type { Records } from "@/lib/server/records";
import { SUBJECTS } from "@/lib/setup";
import { STREAK_MINUTES } from "@/lib/streak";
import styles from "./records.module.css";

export function minutesText(m: number) {
  if (m < 60) return `${m}분`;
  return m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m / 60}시간`;
}

/** What to do today for the flame, in one line. */
export function streakHint(r: Pick<Records, "streak" | "today">) {
  if (r.today.total > 0 && r.today.done >= r.today.total) return "오늘 완주! 불꽃이 켜졌어요";
  if (r.streak.today) return "오늘도 불꽃을 지켰어요";
  const left = Math.max(1, STREAK_MINUTES - r.today.minutes);
  if (r.today.minutes > 0) return `${left}분만 더 하면 불꽃이 켜져요`;
  return r.streak.count > 0 ? `오늘 ${STREAK_MINUTES}분 하면 ${r.streak.count + 1}일이 돼요` : `${STREAK_MINUTES}분 공부하면 불꽃이 켜져요`;
}

export function RecordsView({ records: r }: { records: Records }) {
  const fresh = r.totals.answers === 0 && r.totals.days === 0;
  const line = useBuddyLine(fresh ? "hello" : r.streak.count > 0 ? "records" : "comeback");
  const todayShare = Math.min(1, r.today.minutes / STREAK_MINUTES);

  return (
    <section className={styles.records}>
      <h1 className={styles.title}>기록</h1>

      <div className={styles.streakCard} data-lit={r.streak.today || undefined}>
        <div className={styles.streakTop}>
          <Flame lit={r.streak.today} size={56} />
          <div>
            <p className={styles.streakCount}>
              <b>{r.streak.count}</b>일 연속
            </p>
            <p className={styles.streakHint}>{streakHint(r)}</p>
          </div>
        </div>
        {!r.streak.today && (
          <div className={styles.meter} role="progressbar" aria-label="오늘 공부 시간" aria-valuemin={0} aria-valuemax={STREAK_MINUTES} aria-valuenow={Math.min(STREAK_MINUTES, r.today.minutes)}>
            <i style={{ width: `${todayShare * 100}%` }} />
          </div>
        )}
        <WeekDots week={r.week} />
        {r.best > 1 && <p className={styles.best}>최고 기록 {r.best}일</p>}
      </div>

      <MascotSays mood={fresh ? "happy" : r.streak.today ? "cheer" : r.streak.count > 0 ? "study" : "sad"}>{line}</MascotSays>

      {fresh ? (
        <div className={styles.fresh}>
          <p>첫 돌다리를 건너면 여기에 기록이 쌓여요.</p>
          <PushLink href="/" className={buttonClassName("primary")}>
            공부하러 가기
          </PushLink>
        </div>
      ) : (
        <>
          <h2 className={styles.heading}>오늘</h2>
          <div className={styles.stats}>
            <div className={styles.stat}>
              <span>공부 시간</span>
              <b>{minutesText(r.today.minutes)}</b>
            </div>
            <div className={styles.stat}>
              <span>돌다리</span>
              <b>{r.today.total ? `${r.today.done}/${r.today.total}` : "—"}</b>
            </div>
          </div>

          <h2 className={styles.heading}>과목별 진도</h2>
          <ul className={styles.subjects}>
            {r.subjects.map((s) => {
              const info = SUBJECTS.find((x) => x.id === s.subject)!;
              const rest = Math.max(0, s.total - s.known - s.learning);
              return (
                <li key={s.subject} className={styles.subject} style={{ "--c": info.color } as CSSProperties}>
                  <div className={styles.subjectTop}>
                    <b>{info.name}</b>
                    <span>{s.accuracy === null ? "아직 안 풀었어요" : `정답률 ${s.accuracy}%`}</span>
                  </div>
                  {s.total === 0 ? (
                    <p className={styles.subjectNote}>자료를 올리면 진도가 보여요</p>
                  ) : (
                    <>
                      <div className={styles.bar} aria-hidden="true">
                        <i data-part="known" style={{ flexGrow: s.known }} />
                        <i data-part="learning" style={{ flexGrow: s.learning }} />
                        <i data-part="rest" style={{ flexGrow: rest }} />
                      </div>
                      <p className={styles.subjectNote}>
                        아는 개념 {s.known} · 공부 중 {s.learning} · 남은 개념 {rest}
                      </p>
                    </>
                  )}
                </li>
              );
            })}
          </ul>

          <h2 className={styles.heading}>지금까지</h2>
          <div className={styles.stats} data-three>
            <div className={styles.stat}>
              <span>공부 시간</span>
              <b>{minutesText(r.totals.minutes)}</b>
            </div>
            <div className={styles.stat}>
              <span>푼 문제</span>
              <b>{r.totals.answers}</b>
            </div>
            <div className={styles.stat}>
              <span>공부한 날</span>
              <b>{r.totals.days}일</b>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

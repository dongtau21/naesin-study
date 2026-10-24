"use client";

import { useState, type CSSProperties } from "react";
import { itemOf } from "@/lib/shop";
import { ScoreTab } from "./ScoreTab";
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

const shortDay = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** 기록 A: 맨 위 큰 숫자 = 시험 범위 1회독 진도 % + 지금 속도면 언제 끝나는지 + 과목별 막대 */
function RangeCard({ r }: { r: Records["range"] }) {
  const deadline = r.examDate ? new Date(Date.parse(`${r.examDate}T00:00:00Z`) - 14 * 86_400_000).toISOString().slice(0, 10) : null;
  const early = r.endAt && deadline ? dayDiff(r.endAt, deadline) : null;
  return (
    <div className={styles.rangeCard}>
      <span className={styles.rangeLabel}>시험 범위 1회독</span>
      <b className={styles.rangePct}>{r.pct}%</b>
      <div className={styles.rangeBar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.pct} aria-label="시험 범위 진도">
        <i style={{ width: `${r.pct}%` }} />
      </div>
      <p className={styles.rangeLine}>
        {r.done === r.total && r.total > 0 ? (
          "1회독 끝! 이제 회독·실전이에요 🎉"
        ) : r.endAt ? (
          <>
            지금 속도(하루 {r.pace}돌)면 <em>{shortDay(r.endAt)}</em>에 1회독 끝
          </>
        ) : (
          "이번 주에 돌을 끝내면 끝나는 날을 계산해 줘요"
        )}
      </p>
      {early !== null && r.done < r.total && (
        <p className={styles.rangeSub}>{early >= 0 ? `쌤 기준(시험 2주 전)보다 ${early}일 빨라요 👍` : `쌤 기준(시험 2주 전)보다 ${-early}일 늦어요 · 분량을 조금 늘려요`}</p>
      )}
      <div className={styles.rangeSubjects}>
        {r.bySubject.map((x) => {
          const info = SUBJECTS.find((s) => s.id === x.subject);
          const pct = x.total ? Math.round((x.done / x.total) * 100) : 0;
          return (
            <div key={x.subject} style={{ "--c": info?.color ?? "#777" } as CSSProperties}>
              <span>{info?.name ?? x.subject}</span>
              <i aria-hidden="true">
                <i style={{ width: `${pct}%` }} />
              </i>
              <b>{pct}%</b>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RecordsView({ records: r }: { records: Records }) {
  const fresh = r.totals.answers === 0 && r.totals.days === 0;
  const line = useBuddyLine(fresh ? "hello" : r.streak.count > 0 ? "records" : "comeback");
  const todayShare = Math.min(1, r.today.minutes / STREAK_MINUTES);
  const [tab, setTab] = useState<"study" | "score">("study");
  const title = r.title ? itemOf(r.title) : undefined;
  const card = r.card ? itemOf(r.card) : undefined;
  const delta = r.range.week !== null && r.range.lastWeek !== null ? r.range.week - r.range.lastWeek : null;

  return (
    <section className={styles.records}>
      <div className={styles.titleRow}>
        <h1 className={styles.title}>기록</h1>
        {title && (
          <span className={styles.titleTag}>
            {title.icon} {title.name}
          </span>
        )}
      </div>

      <div className={styles.seg} role="tablist" aria-label="기록">
        <button type="button" role="tab" aria-selected={tab === "study"} onClick={() => setTab("study")}>
          공부 기록
        </button>
        <button type="button" role="tab" aria-selected={tab === "score"} onClick={() => setTab("score")}>
          성적 · 입시
        </button>
      </div>

      {tab === "score" ? (
        <ScoreTab plan={r.plan} />
      ) : (
        <>
          <RangeCard r={r.range} />

          {(r.range.week !== null || r.range.weakest) && (
            <div className={styles.duo}>
              <div className={styles.duoCell}>
                <span>정답률 (이번 주)</span>
                <b>{r.range.week === null ? "—" : `${r.range.week}%`}</b>
                {delta !== null && delta !== 0 && <em data-up={delta > 0 || undefined}>{delta > 0 ? `▲ ${delta}` : `▼ ${-delta}`}</em>}
              </div>
              {r.range.weakest ? (
                <PushLink href={`/study/${r.range.weakest.packId}?start=wrongs`} className={styles.duoCell} data-link>
                  <span>제일 약한 단원</span>
                  <b className={styles.weak}>{r.range.weakest.title}</b>
                  <small>
                    정답률 {r.range.weakest.accuracy}%{r.range.weakest.wrongs ? ` · 오답 ${r.range.weakest.wrongs} · 다시 풀기 ›` : ""}
                  </small>
                </PushLink>
              ) : (
                <div className={styles.duoCell}>
                  <span>제일 약한 단원</span>
                  <small>문제를 5개 넘게 풀면 보여요</small>
                </div>
              )}
            </div>
          )}

          <div
            className={styles.streakCard}
            data-lit={r.streak.today || undefined}
            data-card={card?.id}
            style={
              card
                ? ({
                    "--t1": card.tone[0],
                    "--t2": card.tone[1],
                  } as CSSProperties)
                : undefined
            }
          >
            <div className={styles.streakTop}>
              <Flame lit={r.streak.today} size={56} tint={r.flame} />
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
            <p className={styles.tickets}>
              🎫 휴식권 {r.rest.left}장{r.rest.today ? " · 오늘은 쉬는 날" : ""} · <PushLink href="/shop">💎 상점</PushLink>
            </p>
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
        </>
      )}
    </section>
  );
}

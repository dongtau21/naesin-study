"use client";

import { useState, type CSSProperties } from "react";
import { Art } from "@/components/Art";
import { PushLink } from "@/components/PushLink";
import type { Stone } from "@/lib/planner";
import { SUBJECTS } from "@/lib/setup";
import { currentStone, pathOffset, planMinutes, sections, STAGE_LABEL } from "@/lib/todayView";
import styles from "./homePath.module.css";

const CHECK = <path d="M7 13l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />;
const STAR = <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor" />;
const LOCK = (
  <g fill="currentColor">
    <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.6" />
  </g>
);

/** Today's stepping stones, Duolingo-style: coloured subject banners, a winding path, one stone to do now. */
export function HomePath({ stones }: { stones: Stone[] }) {
  const now = currentStone(stones);
  const done = stones.filter((s) => s.status === "done").length;
  const [shake, setShake] = useState<{ id: string; n: number } | null>(null);

  return (
    <section className={styles.path} aria-label="오늘의 돌다리">
      <div className={styles.summary}>
        <h1>
          오늘 <b>{planMinutes(stones)}분</b> · {done}/{stones.length} 완료
        </h1>
        <PushLink href="/today" className={styles.replan}>
          다시 짜기
        </PushLink>
      </div>

      {now === -1 && <p className={styles.finished}>오늘 할 일을 다 했어요!</p>}

      {sections(stones).map((sec) => {
        const subject = SUBJECTS.find((x) => x.id === sec.subject);
        return (
          <div key={sec.stones[0].stone.id} className={styles.section} style={{ "--c": subject?.color ?? "var(--blue)" } as CSSProperties}>
            <header className={styles.banner}>
              <b>{subject?.name}</b>
              <span>
                {[...new Set(sec.stones.map((s) => STAGE_LABEL[s.stone.stage]))].join(" · ")} · {sec.stones.length}개
              </span>
            </header>
            <ol className={styles.stones}>
              {/* A drawing on whichever side the path leaves empty here, like Duolingo's characters. */}
              <li
                aria-hidden="true"
                className={styles.art}
                data-side={sec.stones.reduce((sum, s) => sum + pathOffset(s.index), 0) >= 0 ? "left" : "right"}
              >
                <Art name={sec.subject} />
              </li>
              {sec.stones.map(({ stone, index }) => {
                const state = stone.status === "done" ? "done" : index === now ? "now" : "locked";
                const shift = { "--x": `${pathOffset(index)}px` } as CSSProperties;
                return (
                  <li key={stone.id} className={styles.slot} style={shift}>
                    {state === "now" ? (
                      <>
                        <span className={styles.bubble} aria-hidden="true">
                          시작
                        </span>
                        <PushLink href={`/lesson/${stone.id}`} className={styles.stone} data-state="now" aria-label={`지금 할 돌: ${stone.title}`}>
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            {STAR}
                          </svg>
                        </PushLink>
                      </>
                    ) : (
                      <button
                        type="button"
                        key={shake?.id === stone.id ? shake.n : 0}
                        className={styles.stone}
                        data-state={state}
                        data-shake={shake?.id === stone.id || undefined}
                        aria-label={state === "done" ? `끝낸 돌: ${stone.title}` : `잠긴 돌: ${stone.title}`}
                        onClick={() => state === "locked" && setShake({ id: stone.id, n: (shake?.n ?? 0) + 1 })}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          {state === "done" ? CHECK : LOCK}
                        </svg>
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
    </section>
  );
}

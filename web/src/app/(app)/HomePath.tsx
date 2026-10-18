"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Art } from "@/components/Art";
import { buttonClassName } from "@/components/Button";
import { PushLink } from "@/components/PushLink";
import { coursePath, openingSubject, type PathNode } from "@/lib/coursePath";
import type { Stone } from "@/lib/planner";
import type { Course } from "@/lib/server/course";
import { SUBJECTS, type SubjectId } from "@/lib/setup";
import { currentStone, pathOffset, planMinutes, STAGE_LABEL } from "@/lib/todayView";
import styles from "./homePath.module.css";

const CHECK = <path d="M7 13l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />;
const STAR = <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor" />;
const BOOK = <path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5v13c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z M12 6v13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />;
const LOCK = (
  <g fill="currentColor">
    <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.6" />
  </g>
);
const TROPHY = (
  <g fill="currentColor">
    <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
    <path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 4M17 6h2.5a2.5 2.5 0 0 1-2.6 4" fill="none" stroke="currentColor" strokeWidth="2" />
    <rect x="10.8" y="13" width="2.4" height="4" />
    <rect x="8" y="17" width="8" height="3" rx="1" />
  </g>
);

const GROUP_NOTE = { done: "다 아는 개념이에요 · 카드로 복습해요", partial: "공부 중이에요 · 계획에 다시 나와요", locked: "아직 안 배웠어요 · 순서대로 열려요" } as const;

/**
 * Home, Duolingo-style: pick a subject on top, and its whole exam range is one long winding path,
 * climbed from the bottom up. A big start bar always opens today's next stone (the session runs on from there).
 * Today's stones sit where their concepts are; what's done shows a check, what's ahead is locked.
 */
export function HomePath({ stones, course }: { stones: Stone[]; course: Course }) {
  const now = currentStone(stones);
  const done = stones.filter((s) => s.status === "done").length;
  const [subject, setSubject] = useState<SubjectId | null>(() => openingSubject(course.subjects, stones));
  const [open, setOpen] = useState<string | null>(null);
  const [shake, setShake] = useState<{ key: string; n: number } | null>(null);
  const units = useMemo(() => (subject ? coursePath(course.concepts, stones, subject) : []), [course.concepts, stones, subject]);

  // where the path opens: the stone to do now, else today's first stone here, else the first thing not done
  const nodes = units.flatMap((u) => u.nodes);
  const focusKey = (
    nodes.find((n) => n.kind === "stone" && n.index === now) ??
    nodes.find((n) => n.kind === "stone" && n.stone.status !== "done") ??
    nodes.find((n) => n.kind === "group" && n.state !== "done") ??
    nodes[nodes.length - 1]
  )?.key;
  const focusRef = useRef<HTMLLIElement>(null);
  const firstScroll = useRef(true);
  useEffect(() => {
    // after the router's own scroll-to-top on arrival, so wait two frames
    const behavior = firstScroll.current ? "instant" : "smooth";
    firstScroll.current = false;
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => focusRef.current?.scrollIntoView({ block: "center", behavior }));
    });
    return () => cancelAnimationFrame(id);
  }, [subject]);

  const info = SUBJECTS.find((x) => x.id === subject);
  const todayHere = stones.filter((s) => s.subject === subject);
  const allKnown = nodes.length > 0 && units.every((u) => u.known === u.total) && todayHere.every((s) => s.status === "done");
  let n = 0; // winding position along this subject's path

  function pick(id: SubjectId) {
    setSubject(id);
    setOpen(null);
  }

  function renderNode(node: PathNode) {
    const shift = { "--x": `${pathOffset(n++)}px` } as CSSProperties;
    const focus = node.key === focusKey ? focusRef : undefined;
    if (node.kind === "stone") {
      const { stone, index } = node;
      const state = stone.status === "done" ? "done" : index === now ? "now" : "locked";
      return (
        <li key={node.key} ref={focus} className={styles.slot} style={shift} data-today>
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
              key={shake?.key === node.key ? shake.n : 0}
              className={styles.stone}
              data-state={state}
              data-shake={shake?.key === node.key || undefined}
              aria-label={state === "done" ? `끝낸 돌: ${stone.title}` : `오늘 이따 할 돌: ${stone.title}`}
              onClick={() => state === "locked" && setShake({ key: node.key, n: (shake?.n ?? 0) + 1 })}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {state === "done" ? CHECK : LOCK}
              </svg>
            </button>
          )}
          <span className={styles.todayTag}>{STAGE_LABEL[stone.stage]}</span>
        </li>
      );
    }
    const isOpen = open === node.key;
    return (
      <li key={node.key} ref={focus} className={styles.slot} style={shift}>
        <button
          type="button"
          key={shake?.key === node.key ? shake.n : 0}
          className={styles.stone}
          data-state={node.state === "locked" ? "locked" : "done"}
          data-group={node.state}
          data-shake={shake?.key === node.key || undefined}
          aria-expanded={isOpen}
          aria-label={`${node.names.join(", ")}: ${GROUP_NOTE[node.state]}`}
          onClick={() => {
            setOpen(isOpen ? null : node.key);
            if (node.state === "locked") setShake({ key: node.key, n: (shake?.n ?? 0) + 1 });
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {node.state === "done" ? CHECK : node.state === "partial" ? BOOK : LOCK}
          </svg>
        </button>
        {node.emphasized && (
          <span className={styles.star} aria-label="쌤 강조">
            ⭐
          </span>
        )}
        {isOpen && (
          <div className={styles.pop} role="status">
            <b>{node.names.join(" · ")}</b>
            {node.emphasized && <span>⭐ 쌤이 강조했어요</span>}
            <span>{GROUP_NOTE[node.state]}</span>
          </div>
        )}
      </li>
    );
  }

  return (
    <section className={styles.path} aria-label="공부 길">
      <div className={styles.summary}>
        {stones.length ? (
          <>
            <h1>
              오늘 <b>{planMinutes(stones)}분</b> · {done}/{stones.length} 완료
            </h1>
            <PushLink href="/today" className={styles.replan}>
              다시 짜기
            </PushLink>
          </>
        ) : (
          <h1>시험 범위 전체 길</h1>
        )}
      </div>

      <div className={styles.quick}>
        <PushLink href="/materials/new" className={styles.quickButton}>
          ＋ 자료 더 주기
        </PushLink>
        <Link href="/teacher" className={styles.quickButton}>
          ⭐ 쌤이 이거 나온대
        </Link>
      </div>

      <div className={styles.subjects} role="tablist" aria-label="과목">
        {course.subjects.map((id) => {
          const s = SUBJECTS.find((x) => x.id === id)!;
          const mine = course.concepts.filter((c) => c.subject === id);
          const known = mine.filter((c) => c.state === "known").length;
          const left = stones.filter((x) => x.subject === id && x.status !== "done").length;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={subject === id}
              className={styles.subjectTab}
              style={{ "--c": s.color } as CSSProperties}
              onClick={() => pick(id)}
            >
              <b>{s.name}</b>
              <span>{mine.length ? `${known}/${mine.length}` : "—"}</span>
              {left > 0 && <i className={styles.badge} aria-label={`오늘 남은 돌 ${left}개`}>{left}</i>}
            </button>
          );
        })}
      </div>

      {!stones.length && (
        <div className={styles.planCard}>
          <p>컨디션만 고르면 이 길에서 오늘 할 돌을 골라줘요.</p>
          <PushLink href="/today" className={buttonClassName("primary")}>
            오늘 계획 짜기
          </PushLink>
        </div>
      )}
      {stones.length > 0 && now === -1 && <p className={styles.finished}>오늘 할 일을 다 했어요!</p>}
      {stones.length > 0 && now !== -1 && subject && todayHere.length === 0 && (
        <p className={styles.note}>오늘은 {info?.name} 계획이 없어요. 위에서 숫자가 있는 과목부터 해요.</p>
      )}

      {subject && units.length === 0 && !course.pending[subject] && (
        <div className={styles.planCard}>
          <p>아직 {info?.name} 자료가 없어요. 올리면 여기에 길이 생겨요.</p>
          <PushLink href="/materials/new" className={buttonClassName("ghost")}>
            자료 올리기
          </PushLink>
        </div>
      )}

      <div key={subject} className={styles.course}>
        {units.map((unit, u) => (
          <div key={unit.key} className={styles.section} style={{ "--c": info?.color ?? "var(--blue)" } as CSSProperties}>
            <header className={styles.banner}>
              <span className={styles.unitNo}>{u + 1}단계</span>
              <b>{unit.title}</b>
              <span>
                {unit.sub}
                {unit.total > 0 && ` · ${unit.known}/${unit.total} 완료`}
              </span>
            </header>
            <ol className={styles.stones}>
              <li aria-hidden="true" className={styles.art} data-side={u % 2 ? "right" : "left"}>
                <Art name={subject!} />
              </li>
              {unit.nodes.map(renderNode)}
            </ol>
          </div>
        ))}

        {units.length > 0 && (
          <div className={styles.goal} data-done={allKnown || undefined} style={{ "--c": info?.color ?? "var(--blue)" } as CSSProperties}>
            <span className={styles.trophy} aria-hidden="true">
              <svg viewBox="0 0 24 24">{TROPHY}</svg>
            </span>
            <b>{allKnown ? `${info?.name} 범위 끝!` : "여기까지 가면 범위 끝!"}</b>
          </div>
        )}

      </div>
      {subject && !!course.pending[subject] && (
        <PushLink href="/prepare" className={styles.pending}>
          문제 준비 중인 개념 {course.pending[subject]}개 · 문제 만들기
        </PushLink>
      )}

      {now !== -1 && stones[now] && (
        <PushLink href={`/lesson/${stones[now].id}`} className={styles.startBar}>
          <span>
            오늘 {planMinutes(stones)}분 · 돌 {done + 1}/{stones.length}
            <b>{stones[now].title}</b>
          </span>
          <strong>{done ? "이어서" : "시작"}</strong>
        </PushLink>
      )}
    </section>
  );
}

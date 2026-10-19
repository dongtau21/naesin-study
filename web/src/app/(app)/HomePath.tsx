"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Art } from "@/components/Art";
import { buttonClassName } from "@/components/Button";
import { PushLink } from "@/components/PushLink";
import { coursePath, openingSubject, type PathNode } from "@/lib/coursePath";
import type { Stone } from "@/lib/planner";
import type { Course } from "@/lib/server/course";
import { SUBJECTS, type SubjectId } from "@/lib/setup";
import { currentStone, pathOffset } from "@/lib/todayView";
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

/** 오늘 기본 = 45분 · 돌 9개 (user's choice; the lever on /today still changes it). */
const DEFAULT_CONDITION = 3;
const GROUP_NOTE = { done: "다 아는 개념 · 카드로 복습해요", partial: "공부 중 · 계획에 다시 나와요", locked: "아직 안 배웠어요" } as const;

/**
 * Home = Duolingo: one subject's path climbing from the bottom, the current stone with a "시작" bubble,
 * one sticky bar (subject · today's goal) and the current unit's banner. Nothing else on screen.
 * Tapping 시작 with no plan yet plans today (45분) and starts right away — the session runs on from there.
 */
export function HomePath({ stones, course }: { stones: Stone[]; course: Course }) {
  const router = useRouter();
  const now = currentStone(stones);
  const done = stones.filter((s) => s.status === "done").length;
  const [subject, setSubject] = useState<SubjectId | null>(() => openingSubject(course.subjects, stones));
  const [picking, setPicking] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startFailed, setStartFailed] = useState(false);
  const units = useMemo(() => (subject ? coursePath(course.concepts, stones, subject) : []), [course.concepts, stones, subject]);
  const info = SUBJECTS.find((x) => x.id === subject);
  const nodes = units.flatMap((u) => u.nodes);

  // the one stone you can start: today's current stone here, else (no plan) the first thing not learned
  const nowStone = nodes.find((n) => n.kind === "stone" && n.index === now);
  const startNode = nowStone ?? (stones.length ? undefined : nodes.find((n) => n.kind === "group" && n.state !== "done"));
  const focusKey = (startNode ?? nodes.find((n) => n.kind === "stone" && n.stone.status !== "done") ?? nodes.find((n) => n.kind === "group" && n.state !== "done") ?? nodes[0])?.key;
  const focusUnit = Math.max(0, units.findIndex((u) => u.nodes.some((n) => n.key === focusKey)));

  const focusRef = useRef<HTMLLIElement>(null);
  const firstScroll = useRef(true);
  useEffect(() => {
    const behavior = firstScroll.current ? "instant" : "smooth";
    firstScroll.current = false;
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => focusRef.current?.scrollIntoView({ block: "center", behavior }));
    });
    return () => cancelAnimationFrame(id);
  }, [subject]);

  /** No plan yet: plan today (45분) and go straight into the first stone. */
  async function startDay() {
    if (starting) return;
    setStarting(true);
    setStartFailed(false);
    try {
      const res = (await (await fetch("/api/today", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ condition: DEFAULT_CONDITION }) })).json()) as {
        ok: boolean;
        stones?: Stone[];
      };
      const first = res.stones?.[0];
      if (!res.ok || !first) throw new Error();
      router.refresh();
      router.push(`/lesson/${encodeURIComponent(first.id)}`);
    } catch {
      setStartFailed(true);
      setStarting(false);
    }
  }

  let n = 0; // winding position along this subject's path
  function renderNode(node: PathNode) {
    const shift = { "--x": `${pathOffset(n++)}px` } as CSSProperties;
    const focus = node.key === focusKey ? focusRef : undefined;
    if (node.key === startNode?.key) {
      return (
        <li key={node.key} ref={focus} className={styles.slot} style={shift}>
          <span className={styles.bubble} aria-hidden="true">
            {done ? "이어서" : "시작"}
          </span>
          {node.kind === "stone" ? (
            <PushLink href={`/lesson/${node.stone.id}`} className={styles.stone} data-state="now" aria-label={`시작: ${node.stone.title}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {STAR}
              </svg>
            </PushLink>
          ) : (
            <button type="button" className={styles.stone} data-state="now" aria-label="오늘 공부 시작" onClick={startDay} disabled={starting} aria-busy={starting}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {STAR}
              </svg>
            </button>
          )}
        </li>
      );
    }
    if (node.kind === "stone") {
      const state = node.stone.status === "done" ? "done" : "locked";
      return (
        <li key={node.key} ref={focus} className={styles.slot} style={shift}>
          <span className={styles.stone} data-state={state} role="img" aria-label={state === "done" ? `끝낸 돌: ${node.stone.title}` : `오늘 이따 할 돌: ${node.stone.title}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {state === "done" ? CHECK : LOCK}
            </svg>
          </span>
        </li>
      );
    }
    const isOpen = open === node.key;
    return (
      <li key={node.key} ref={focus} className={styles.slot} style={shift}>
        <button
          type="button"
          className={styles.stone}
          data-state={node.state === "locked" ? "locked" : "done"}
          data-group={node.state}
          aria-expanded={isOpen}
          aria-label={`${node.names.join(", ")}: ${GROUP_NOTE[node.state]}`}
          onClick={() => setOpen(isOpen ? null : node.key)}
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

  const goal = stones.length || 9;
  const unit = units[focusUnit];

  return (
    <section className={styles.path} aria-label="공부 길" style={{ "--c": info?.color ?? "var(--blue)" } as CSSProperties}>
      <div className={styles.bar}>
        <button type="button" className={styles.pill} onClick={() => setPicking(true)} aria-haspopup="dialog">
          <i style={{ background: info?.color }} aria-hidden="true" />
          {info?.name ?? "과목"}
          <span aria-hidden="true">▾</span>
        </button>
        <PushLink href="/friends" className={styles.friendsLink} aria-label="친구">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="9" cy="8" r="3.5" fill="currentColor" />
            <circle cx="17" cy="9" r="2.8" fill="currentColor" opacity="0.6" />
            <path d="M2.5 19c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5z" fill="currentColor" />
            <path d="M15.5 13.6c2.9-.3 5.3 1.3 6 4.4h-4.6" fill="currentColor" opacity="0.6" />
          </svg>
        </PushLink>
        <PushLink href="/today" className={styles.goalChip} aria-label={`오늘 목표 ${goal}돌 중 ${done}돌, 바꾸기`}>
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="15" />
            <circle cx="18" cy="18" r="15" style={{ strokeDasharray: `${(done / goal) * 94.2} 94.2` }} />
          </svg>
          오늘 {done}/{goal}
        </PushLink>
      </div>

      <PushLink href="/study" className={styles.packBanner}>
        <b>📘 공부 팩</b>
        <span>교과서·문제집을 문장 하나 빼지 않고 정리한 하루 공부 · 영어 3·4과 준비 완료</span>
      </PushLink>

      {unit && (
        <header className={styles.unitBar}>
          <span>{focusUnit + 1}단계</span>
          <b>{unit.title}</b>
          <small>
            {unit.known}/{unit.total}
          </small>
        </header>
      )}

      {startFailed && (
        <p className={styles.note} role="alert">
          오늘 공부를 못 짰어요. 다시 눌러 주세요.
        </p>
      )}
      {stones.length > 0 && now === -1 && <p className={styles.finished}>오늘 공부 끝! 내일 또 만나요</p>}

      {subject && units.length === 0 && (
        <div className={styles.planCard}>
          <p>{course.pending[subject] ? `${info?.name} 문제를 만드는 중이에요` : `아직 ${info?.name} 자료가 없어요`}</p>
          <PushLink href={course.pending[subject] ? "/prepare" : "/materials/new"} className={buttonClassName("primary")}>
            {course.pending[subject] ? "문제 만들기 보기" : "자료 올리기"}
          </PushLink>
        </div>
      )}

      <div key={subject} className={styles.course}>
        {units.map((u, i) => (
          <div key={u.key} className={styles.section}>
            {i !== focusUnit && (
              <p className={styles.divider}>
                <span>
                  {i + 1}단계 · {u.title}
                </span>
              </p>
            )}
            <ol className={styles.stones}>
              <li aria-hidden="true" className={styles.art} data-side={i % 2 ? "right" : "left"}>
                <Art name={subject!} />
              </li>
              {u.nodes.map(renderNode)}
            </ol>
          </div>
        ))}
        {units.length > 0 && (
          <div className={styles.goal}>
            <span className={styles.trophy} aria-hidden="true">
              <svg viewBox="0 0 24 24">{TROPHY}</svg>
            </span>
            <b>범위 끝!</b>
          </div>
        )}
      </div>

      {picking && (
        <div className={styles.sheetBack} role="dialog" aria-modal="true" aria-label="과목 고르기" onClick={() => setPicking(false)}>
          <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
            {course.subjects.map((id) => {
              const s = SUBJECTS.find((x) => x.id === id)!;
              const mine = course.concepts.filter((c) => c.subject === id);
              const known = mine.filter((c) => c.state === "known").length;
              const left = stones.filter((x) => x.subject === id && x.status !== "done").length;
              return (
                <button
                  key={id}
                  type="button"
                  className={styles.sheetRow}
                  aria-pressed={subject === id}
                  onClick={() => {
                    setSubject(id);
                    setOpen(null);
                    setPicking(false);
                  }}
                >
                  <i style={{ background: s.color }} aria-hidden="true" />
                  <b>{s.name}</b>
                  <span>
                    {mine.length ? `${known}/${mine.length} 개념` : "자료 없음"}
                    {left ? ` · 오늘 ${left}돌` : ""}
                    {course.pending[id] ? ` · 문제 준비 ${course.pending[id]}` : ""}
                  </span>
                </button>
              );
            })}
            <div className={styles.sheetLinks}>
              <PushLink href="/materials/new" className={buttonClassName("ghost")}>
                ＋ 자료 올리기
              </PushLink>
              <PushLink href="/materials" className={buttonClassName("flat")}>
                자료함
              </PushLink>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

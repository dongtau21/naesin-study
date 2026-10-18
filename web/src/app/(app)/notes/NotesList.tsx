"use client";

import { useState, type CSSProperties } from "react";
import { Mascot } from "@/components/Mascot";
import { PushLink } from "@/components/PushLink";
import { buttonClassName } from "@/components/Button";
import { SUBJECTS } from "@/lib/setup";
import type { WrongConcept } from "@/lib/server/lesson";
import styles from "./notes.module.css";

/** 오답 노트: missed questions grouped by concept, filterable by subject, each with 다시 풀기. */
export function NotesList({ notes }: { notes: WrongConcept[] }) {
  const subjects = SUBJECTS.filter((s) => notes.some((n) => n.subject === s.id));
  const [tab, setTab] = useState<string>("all");
  const shown = tab === "all" ? notes : notes.filter((n) => n.subject === tab);

  if (notes.length === 0) {
    return (
      <section className={styles.empty}>
        <Mascot mood="cheer" size={140} />
        <h1>틀린 문제가 없어요</h1>
        <p>문제를 틀리면 개념별로 여기 모여요. 다시 맞히면 사라져요.</p>
        <PushLink href="/" className={buttonClassName("primary")}>
          공부하러 가기
        </PushLink>
      </section>
    );
  }

  return (
    <section className={styles.notes}>
      <h1 className={styles.title}>오답 노트</h1>
      <div className={styles.tabs} role="tablist" aria-label="과목">
        <button type="button" role="tab" aria-selected={tab === "all"} className={styles.tab} onClick={() => setTab("all")}>
          전체 {notes.length}
        </button>
        {subjects.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={tab === s.id} className={styles.tab} onClick={() => setTab(s.id)}>
            {s.name} {notes.filter((n) => n.subject === s.id).length}
          </button>
        ))}
      </div>
      <ul className={styles.list}>
        {shown.map((n) => {
          const subject = SUBJECTS.find((s) => s.id === n.subject);
          return (
            <li key={n.concept_id} className={styles.row} style={{ "--c": subject?.color ?? "var(--blue)" } as CSSProperties}>
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.text}>
                <b>{n.name}</b>
                <small>
                  {subject?.name} · 틀린 문제 {n.question_ids.length}개
                </small>
              </span>
              <PushLink href={`/review/${n.concept_id}`} className={styles.retry}>
                다시 풀기
              </PushLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

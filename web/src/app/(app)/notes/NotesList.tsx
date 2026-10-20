"use client";

import { useState, type CSSProperties } from "react";
import { Mascot } from "@/components/Mascot";
import { PushLink } from "@/components/PushLink";
import { buttonClassName } from "@/components/Button";
import { SUBJECTS } from "@/lib/setup";
import type { WrongConcept } from "@/lib/server/lesson";
import type { PackWrong } from "@/lib/server/packProgress";
import styles from "./notes.module.css";

/** 오답 노트: 공부 팩에서 못 고친 오답(단원별) + 옛 문제 오답(개념별), 과목 탭, 각각 다시 풀기. */
export function NotesList({ notes, packs }: { notes: WrongConcept[]; packs: PackWrong[] }) {
  const subjects = SUBJECTS.filter((s) => notes.some((n) => n.subject === s.id) || packs.some((p) => p.subject === s.id));
  const [tab, setTab] = useState<string>("all");
  const shown = tab === "all" ? notes : notes.filter((n) => n.subject === tab);
  const shownPacks = tab === "all" ? packs : packs.filter((p) => p.subject === tab);
  const countOf = (subject?: string) =>
    notes.filter((n) => !subject || n.subject === subject).length + packs.filter((p) => !subject || p.subject === subject).reduce((n, p) => n + p.count, 0);

  if (notes.length === 0 && packs.length === 0) {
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
          전체 {countOf()}
        </button>
        {subjects.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={tab === s.id} className={styles.tab} onClick={() => setTab(s.id)}>
            {s.name} {countOf(s.id)}
          </button>
        ))}
      </div>
      <ul className={styles.list}>
        {shownPacks.map((p) => {
          const subject = SUBJECTS.find((s) => s.id === p.subject);
          return (
            <li key={p.pack_id} className={styles.row} style={{ "--c": subject?.color ?? "var(--blue)" } as CSSProperties}>
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.text}>
                <b>{p.title}</b>
                <small>
                  {subject?.name} · 틀린 문제 {p.count}개
                </small>
              </span>
              <PushLink href={`/study/${encodeURIComponent(p.pack_id)}?start=wrongs`} className={styles.retry}>
                다시 풀기
              </PushLink>
            </li>
          );
        })}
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

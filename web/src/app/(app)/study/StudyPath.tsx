"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PushLink } from "@/components/PushLink";
import { goBack } from "@/lib/nav";
import type { PackSubject } from "@/lib/packs";
import type { PackSummary } from "@/lib/server/packs";
import styles from "./[id]/pack.module.css";

const SUBJECT_NAME: Record<PackSubject, string> = { english: "영어", korean_history: "한국사", science: "통합과학", social: "통합사회" };
const ORDER: PackSubject[] = ["english", "korean_history", "science", "social"];

/** Packs per subject in school order; the first one not finished is "지금 할 것". Done marks live on this device. */
export function StudyPath({ packs }: { packs: PackSummary[] }) {
  const router = useRouter();
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [started, setStarted] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const t = setTimeout(() => {
      const d: Record<string, boolean> = {};
      const s: Record<string, boolean> = {};
      for (const p of packs) {
        try {
          d[p.id] = !!localStorage.getItem(`pack-done:${p.id}`);
          s[p.id] = !!localStorage.getItem(`pack-session:${p.id}`);
        } catch {}
      }
      setDone(d);
      setStarted(s);
    }, 0);
    return () => clearTimeout(t);
  }, [packs]);

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <button type="button" className={styles.back} aria-label="뒤로" onClick={() => goBack(router)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1>공부 팩</h1>
      </header>
      <p className={styles.sub}>교과서·문제집·기출을 문장 하나 빼지 않고 정리한 하루치 공부예요. 학교 진도 순서대로 하나씩.</p>
      {ORDER.map((subject) => {
        const list = packs.filter((p) => p.subject === subject);
        const now = list.find((p) => !done[p.id]);
        return (
          <section key={subject} className={styles.subject}>
            <h2>
              {SUBJECT_NAME[subject]}
              <span>
                {list.filter((p) => done[p.id]).length}/{list.length || "준비 중"}
              </span>
            </h2>
            {list.length === 0 && <p className={styles.sub}>지금 만들고 있어요.</p>}
            <ol className={styles.packList}>
              {list.map((p) => (
                <li key={p.id}>
                  <PushLink href={`/study/${p.id}`} className={styles.packRow} data-state={done[p.id] ? "done" : p.id === now?.id ? "now" : "todo"}>
                    <span className={styles.stoneDot} aria-hidden="true">
                      {done[p.id] ? "✓" : p.id === now?.id ? "★" : ""}
                    </span>
                    <span className={styles.packText}>
                      <b>{p.title}</b>
                      <small>
                        문장 {p.lines}개 · 문제 {p.questions}개{p.pages ? ` · ${p.pages}` : ""}
                      </small>
                    </span>
                    {p.id === now?.id && <span className={styles.go}>{started[p.id] ? "이어서" : "시작"}</span>}
                  </PushLink>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

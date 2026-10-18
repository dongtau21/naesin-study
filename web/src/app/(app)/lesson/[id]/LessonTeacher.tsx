"use client";

import { useEffect, useRef, useState } from "react";
import { Mascot } from "@/components/Mascot";
import type { LessonQuestion } from "@/lib/lesson";
import { aiMessage } from "@/lib/setupClient";
import styles from "./lesson.module.css";

type Mode = "hint1" | "hint2" | "why" | "easier" | "example";
type Said = { mode: Mode; text: string };

const LABEL: Record<Mode, string> = { hint1: "힌트 1", hint2: "힌트 2", why: "왜 틀렸어?", easier: "더 쉽게", example: "다른 예시로" };

/**
 * The buddy as a tutor on the question screen (a sheet from the bottom).
 * Before answering: 힌트 1 → 힌트 2 → 답 보기 (seeing the answer counts as wrong + 막힘 카드).
 * After a wrong answer: 왜 틀렸어? → 더 쉽게 / 다른 예시로.
 */
export function LessonTeacher({
  q,
  given,
  answered,
  start,
  preview,
  onReveal,
  onHighlight,
  onClose,
}: {
  q: LessonQuestion;
  given: unknown;
  /** the answer was already checked (wrong) */
  answered: boolean;
  start?: Mode;
  preview?: boolean;
  onReveal: () => void;
  onHighlight: (phrase: string | null) => void;
  onClose: () => void;
}) {
  const [said, setSaid] = useState<Said[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  async function ask(mode: Mode) {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    try {
      if (preview) {
        setSaid((s) => [...s, { mode, text: mode === "hint1" ? "문장에서 '언제부터'를 말하는 낱말을 찾아봐~" : "거의 다 왔어! since 뒤에는 시점이 와~" }]);
        return;
      }
      const res = (await (
        await fetch("/api/lesson/help", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ questionId: q.id, mode, given, previous: said.at(-1)?.text ?? "" }),
        })
      ).json()) as { ok: boolean; reason?: string; text?: string; highlight?: string | null };
      if (!res.ok || !res.text) {
        setFailed(res.reason === "nokey" ? "AI 키를 먼저 연결해 주세요." : aiMessage(res.reason));
        return;
      }
      setSaid((s) => [...s, { mode, text: res.text! }]);
      onHighlight(res.highlight ?? null);
    } catch {
      setFailed("선생님을 부르지 못했어요. 인터넷을 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  // opening asks right away (hint 1, or "why" after a wrong answer)
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void ask(start ?? (answered ? "why" : "hint1"));
    // first open only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }), [said.length, busy]);

  const asked = new Set(said.map((s) => s.mode));
  const next: Mode[] = answered ? (["why", "easier", "example"] as Mode[]).filter((m) => m !== "why" || !asked.has("why")) : asked.has("hint2") ? [] : asked.has("hint1") ? ["hint2"] : ["hint1"];

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="AI 선생님" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.tutor}>
        <header className={styles.tutorHead}>
          <Mascot mood={busy ? "think" : "happy"} size={48} />
          <b>AI 선생님</b>
          <button type="button" className={styles.tutorClose} aria-label="닫기" onClick={onClose}>
            ✕
          </button>
        </header>
        <ol className={styles.tutorList}>
          {said.map((s, i) => (
            <li key={i}>
              <span>{LABEL[s.mode]}</span>
              <p>{s.text}</p>
            </li>
          ))}
          {busy && <li className={styles.tutorTyping}>생각하는 중…</li>}
          {failed && (
            <li className={styles.tutorFailed} role="alert">
              {failed}
            </li>
          )}
          <div ref={endRef} />
        </ol>
        <div className={styles.tutorActions}>
          {next.map((m) => (
            <button key={m} type="button" className={styles.tutorChip} disabled={busy} onClick={() => ask(m)}>
              {LABEL[m]}
            </button>
          ))}
          {!answered && (
            <button type="button" className={styles.tutorReveal} disabled={busy} onClick={onReveal}>
              답 보기 <small>(틀린 걸로 해요)</small>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

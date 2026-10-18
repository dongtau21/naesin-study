"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { Mascot } from "@/components/Mascot";
import type { ConceptCard } from "@/lib/lesson";
import styles from "./lesson.module.css";

/** 개념 설명 카드: read the explanation first (원 §6 ① 이해), then the questions check it. */
export function ConceptCardStep({ card, subject, onNext }: { card: ConceptCard; subject: string; onNext: () => void }) {
  return (
    <>
      <main className={styles.body}>
        <p className={styles.kind}>
          <span>개념 배우기</span>
          <span className={styles.chip}>{subject}</span>
        </p>
        <h1 className={styles.prompt}>{card.name}</h1>
        <div className={styles.learn}>
          <p className={styles.learnCore}>{card.core}</p>
          {card.quote && (
            <blockquote className={styles.learnQuote}>
              <span>교과서</span>
              {card.quote}
            </blockquote>
          )}
          {card.example && (
            <p className={styles.learnExample}>
              <b>예를 들면</b>
              {card.example}
            </p>
          )}
          {card.remember.length > 0 && (
            <div className={styles.learnKeys}>
              <b>꼭 외울 말</b>
              <ul>
                {card.remember.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </main>
      <footer className={styles.footer}>
        <Button variant="primary" onClick={onNext}>
          이해했어요, 확인해 볼게요
        </Button>
      </footer>
    </>
  );
}

type Said = { good: boolean; feedback: string };

/** "내 말로 설명해봐": one line in my own words; the AI says what's right and what's missing (not scored). */
export function SayStep({ card, subject, preview, onNext }: { card: ConceptCard; subject: string; preview?: boolean; onNext: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);

  async function send() {
    if (!text.trim() || busy) return;
    if (preview) return setSaid({ good: true, feedback: "좋아! 핵심을 잘 짚었어." });
    setBusy(true);
    try {
      const res = (await (await fetch("/api/lesson/say", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ conceptId: card.concept_id, text }) })).json()) as { ok: boolean } & Partial<Said>;
      setSaid(res.ok ? { good: !!res.good, feedback: res.feedback ?? "" } : { good: true, feedback: "지금은 확인을 못 했어. 그래도 말로 해 본 것만으로 훨씬 오래 기억나!" });
    } catch {
      setSaid({ good: true, feedback: "지금은 확인을 못 했어. 그래도 말로 해 본 것만으로 훨씬 오래 기억나!" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <main className={styles.body}>
        <p className={styles.kind}>
          <span>내 말로 설명하기</span>
          <span className={styles.chip}>{subject}</span>
        </p>
        <h1 className={styles.prompt}>&lsquo;{card.name}&rsquo;을 친구한테 설명하듯 한두 문장으로 써 봐</h1>
        <textarea
          className={styles.textarea}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="예: 이건 ~하는 거야. 왜냐하면 ~"
          maxLength={400}
          disabled={!!said || busy}
          aria-label="내 말로 설명"
        />
        {said && (
          <div className={styles.sayBack} data-good={said.good || undefined}>
            <Mascot mood={said.good ? "cheer" : "think"} size={48} />
            <p>{said.feedback}</p>
          </div>
        )}
      </main>
      <footer className={styles.footer}>
        {said ? (
          <Button variant="primary" onClick={onNext}>
            계속
          </Button>
        ) : (
          <>
            <Button variant="primary" onClick={send} disabled={!text.trim()} busy={busy}>
              확인받기
            </Button>
            <button type="button" className={styles.skip} onClick={onNext} disabled={busy}>
              지금은 건너뛸게요
            </button>
          </>
        )}
      </footer>
    </>
  );
}

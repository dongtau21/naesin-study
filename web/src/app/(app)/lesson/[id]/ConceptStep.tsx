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

/** 백지 인출: the day ends by writing everything I remember; what's missing comes back tomorrow. */
export function RecallStep({ preview, onDone }: { preview?: boolean; onDone: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ items: { name: string; remembered: boolean }[]; feedback: string } | null>(null);
  const [failed, setFailed] = useState(false);

  async function send() {
    if (!text.trim() || busy) return;
    if (preview) return setResult({ items: [{ name: "광합성", remembered: true }, { name: "세포 호흡", remembered: false }], feedback: "광합성은 완벽! 세포 호흡은 내일 다시 보자." });
    setBusy(true);
    setFailed(false);
    try {
      const res = (await (await fetch("/api/lesson/recall", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })).json()) as {
        ok: boolean;
        items?: { name: string; remembered: boolean }[];
        feedback?: string;
      };
      if (!res.ok) throw new Error();
      setResult({ items: res.items ?? [], feedback: res.feedback ?? "" });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.screen}>
      <main className={styles.body}>
        <p className={styles.kind}>
          <span>마무리 · 백지 인출</span>
        </p>
        <h1 className={styles.prompt}>오늘 배운 거, 안 보고 떠오르는 대로 다 써 봐</h1>
        <p className={styles.source}>키워드만 써도 돼요. 떠올리는 순간 기억이 제일 단단해져요.</p>
        {!result ? (
          <textarea
            className={styles.textarea}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="예: 광합성 - 엽록체, 명반응은 틸라코이드…"
            maxLength={1500}
            disabled={busy}
            aria-label="오늘 배운 것"
          />
        ) : (
          <>
            <ul className={styles.recall}>
              {result.items.map((it) => (
                <li key={it.name} data-ok={it.remembered || undefined}>
                  <b>{it.remembered ? "✓" : "✕"}</b>
                  {it.name}
                </li>
              ))}
            </ul>
            {result.feedback && <p className={styles.explain}>{result.feedback}</p>}
            {result.items.some((i) => !i.remembered) && <p className={styles.source}>✕ 개념은 내일 워밍업에 다시 나와요.</p>}
          </>
        )}
        {failed && (
          <p className={styles.source} role="alert">
            지금은 확인을 못 했어요. 다시 눌러 보거나 그냥 끝내도 돼요.
          </p>
        )}
      </main>
      <footer className={styles.footer}>
        {result ? (
          <Button variant="primary" onClick={onDone}>
            오늘 공부 끝!
          </Button>
        ) : (
          <>
            <Button variant="primary" onClick={send} disabled={!text.trim()} busy={busy}>
              확인받기
            </Button>
            <button type="button" className={styles.skip} onClick={onDone} disabled={busy}>
              오늘은 건너뛸게요
            </button>
          </>
        )}
      </footer>
    </div>
  );
}

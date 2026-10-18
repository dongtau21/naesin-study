"use client";

import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Button, buttonClassName } from "@/components/Button";
import { Mascot, MascotSays, useBuddyLine } from "@/components/Mascot";
import { PushLink } from "@/components/PushLink";
import { SUBJECTS } from "@/lib/setup";
import { playCorrect } from "@/lib/sound";
import type { ReviewCard } from "@/lib/server/cards";
import styles from "./cards.module.css";

const SWIPE = 90;

/**
 * ClassCard-style review: tap to flip, swipe (or tap) right = 알아, left = 몰라.
 * Answers are sent in the background so the next card is instant. `preview` never saves.
 */
export function CardDeck({ cards, total, preview }: { cards: ReviewCard[]; total: number; preview?: boolean }) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<"left" | "right" | null>(null);
  const [known, setKnown] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const cheer = useBuddyLine("cheer");

  if (cards.length === 0) {
    return total === 0 ? (
      <section className={styles.empty}>
        <Mascot mood="think" size={140} />
        <h1>아직 카드가 없어요</h1>
        <p>돌을 하나 끝내면 그 개념이 복습 카드가 돼요. 까먹을 때쯤 다시 나와요.</p>
        <PushLink href="/" className={buttonClassName("primary")}>
          공부하러 가기
        </PushLink>
      </section>
    ) : (
      <section className={styles.empty}>
        <Mascot mood="cheer" size={140} />
        <h1>오늘 복습 끝!</h1>
        <p>카드 {total}장 중 오늘 볼 건 다 봤어요. 내일 다시 올게요.</p>
      </section>
    );
  }

  const card = cards[i];
  if (!card) {
    return (
      <section className={styles.empty}>
        <Mascot mood="cheer" size={160} />
        <h1>오늘 복습 끝!</h1>
        <MascotSays mood="cheer">{cheer}</MascotSays>
        <p className={styles.tally}>
          {cards.length}장 중 <b>{known}장</b> 알았어요
        </p>
      </section>
    );
  }

  const subject = SUBJECTS.find((s) => s.id === card.subject);

  function decide(isKnown: boolean) {
    if (leaving) return;
    setLeaving(isKnown ? "right" : "left");
    if (isKnown) {
      setKnown((k) => k + 1);
      playCorrect();
    }
    if (!preview) {
      void fetch(`/api/cards/${card.concept_id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ known: isKnown }) }).catch(() => {});
    }
    setTimeout(() => {
      setI((n) => n + 1);
      setFlipped(false);
      setDx(0);
      setLeaving(null);
    }, 260);
  }

  function down(e: PointerEvent) {
    start.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
    moved.current = false;
  }
  function move(e: PointerEvent) {
    if (!start.current) return;
    const x = e.clientX - start.current.x;
    if (Math.abs(x) > 8) moved.current = true;
    setDx(x);
  }
  function up() {
    if (!start.current) return;
    start.current = null;
    setDragging(false);
    if (dx > SWIPE) decide(true);
    else if (dx < -SWIPE) decide(false);
    else {
      if (!moved.current) setFlipped((f) => !f);
      setDx(0);
    }
  }

  const x = leaving === "right" ? 480 : leaving === "left" ? -480 : dx;
  const style = { "--x": `${x}px`, "--r": `${x / 18}deg`, "--c": subject?.color ?? "var(--blue)" } as CSSProperties;

  return (
    <section className={styles.deck}>
      <div className={styles.count}>
        <span>
          {i + 1} / {cards.length}
        </span>
        {card.stuck && <span className={styles.stuck}>막힘 카드</span>}
      </div>
      <div className={styles.stage}>
        {cards[i + 1] && <div className={styles.next} aria-hidden="true" />}
        <div
          className={styles.card}
          style={style}
          data-flipped={flipped || undefined}
          data-dragging={(dragging && !leaving) || undefined}
          data-hint={dx > 30 ? "know" : dx < -30 ? "dont" : undefined}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          role="button"
          tabIndex={0}
          aria-label={flipped ? `${card.name} 설명` : `${card.name}, 눌러서 뒤집기`}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setFlipped((f) => !f)}
        >
          {/* one side at a time (Safari mirrors 3D back faces); it turns in when flipped */}
          {flipped ? (
            <div key="back" className={`${styles.face} ${styles.back}`}>
              <span className={styles.subject}>{card.name}</span>
              <p className={styles.summary}>{card.summary}</p>
              <p className={styles.evidence}>근거 · {card.evidence}</p>
            </div>
          ) : (
            <div key="front" className={styles.face}>
              <span className={styles.subject}>{subject?.name ?? "개념"}</span>
              <h1 className={styles.name}>{card.name}</h1>
              <p className={styles.hint}>눌러서 뒤집기</p>
            </div>
          )}
          <span className={styles.stamp} data-kind="know">
            알아
          </span>
          <span className={styles.stamp} data-kind="dont">
            몰라
          </span>
        </div>
      </div>
      <div className={styles.actions}>
        <Button variant="ghost" className={styles.dont} onClick={() => decide(false)}>
          몰라
        </Button>
        <Button variant="primary" className={styles.know} onClick={() => decide(true)}>
          알아
        </Button>
      </div>
    </section>
  );
}

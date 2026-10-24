"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Mascot, useBuddyId } from "@/components/Mascot";
import { Demo } from "@/components/WhatsNew";
import { goBack, goForward } from "@/lib/nav";
import { TOUR, TOUR_KEY } from "@/lib/tour";
import demo from "@/components/WhatsNew.module.css";
import styles from "./tour.module.css";

const MOODS = ["happy", "cheer", "study", "wow", "think", "happy", "cheer", "wow", "shy", "study"] as const;

/** 캐릭터가 넘겨 주는 투어: 위 진행 막대 · 실제 기능 시연 · 캐릭터 말풍선(고른 캐릭터 말투) · 건너뛰기/다음 · 바로 가기 */
export function TourScreen() {
  const router = useRouter();
  const buddy = useBuddyId();
  const [at, setAt] = useState(0);
  const slide = TOUR[at];
  const last = at === TOUR.length - 1;

  function done(href?: string) {
    try {
      localStorage.setItem(TOUR_KEY, "1");
    } catch {}
    void fetch("/api/tour", { method: "POST" }).catch(() => {});
    if (href) goForward(router, href);
    else goBack(router);
  }

  return (
    <div className={styles.screen}>
      <header className={styles.head}>
        <b>앱 둘러보기</b>
        <span>
          {at + 1} / {TOUR.length}
        </span>
      </header>
      <div className={styles.progress} aria-hidden="true">
        {TOUR.map((t, i) => (
          <button key={t.id} type="button" data-on={i <= at || undefined} onClick={() => setAt(i)} tabIndex={-1} />
        ))}
      </div>

      <h1 className={styles.title} key={`t${at}`}>
        {slide.title}
      </h1>
      <div className={`${demo.stage} ${styles.stage}`} key={at} aria-hidden="true">
        <Demo kind={slide.demo} />
      </div>

      <div className={styles.says}>
        <Mascot mood={MOODS[at % MOODS.length]} size={72} />
        <p className={styles.bubble} key={`s${at}`} aria-live="polite">
          {slide.say[buddy]}
        </p>
      </div>

      <button type="button" className={styles.jump} onClick={() => done(slide.href)}>
        {slide.go} ›
      </button>

      <div className={styles.actions}>
        {at > 0 ? (
          <button type="button" className={styles.ghost} onClick={() => setAt(at - 1)}>
            이전
          </button>
        ) : (
          <button type="button" className={styles.ghost} onClick={() => done()}>
            건너뛰기
          </button>
        )}
        <button type="button" className={styles.primary} onClick={() => (last ? done() : setAt(at + 1))}>
          {last ? "다 봤어요!" : "다음"}
        </button>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState, type ReactNode } from "react";
import { OPEN_EVENT, RELEASES, SEEN_KEY, type DemoKind } from "@/lib/whatsNew";
import styles from "./WhatsNew.module.css";

/**
 * "이번 업데이트": 앱을 열면 아직 안 본 최신 소식이 공지처럼 한 번 뜬다. 기능마다 한 장, 그 기능을 실제로 쓰는
 * 모습이 작은 화면 안에서 반복 재생된다. 설정에서 다시 열 수 있다 (OPEN_EVENT). 공부 화면 중에는 안 뜬다.
 */
export function WhatsNew() {
  const latest = RELEASES[0];
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      let seen: string | null = null;
      try {
        seen = localStorage.getItem(SEEN_KEY);
      } catch {}
      if (latest.announce && seen !== latest.id && !location.pathname.startsWith("/study") && !location.pathname.startsWith("/lesson")) setOpen(true);
    }, 600);
    const reopen = () => {
      setAt(0);
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, reopen);
    return () => {
      clearTimeout(t);
      window.removeEventListener(OPEN_EVENT, reopen);
    };
  }, [latest.id, latest.announce]);

  function close() {
    try {
      localStorage.setItem(SEEN_KEY, latest.id);
    } catch {}
    setOpen(false);
    setAt(0);
  }

  if (!open) return null;
  const item = latest.items[at];
  const last = at === latest.items.length - 1;
  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="이번 업데이트">
      <div className={styles.sheet}>
        <header className={styles.head}>
          <span className={styles.badge}>✨ 이번 업데이트 · {latest.date}</span>
          <button type="button" className={styles.close} onClick={close} aria-label="닫기">
            ✕
          </button>
        </header>
        <h2 className={styles.release}>{latest.title}</h2>
        <div className={styles.stage} key={at} aria-hidden="true">
          <Demo kind={item.demo} />
        </div>
        <h3 className={styles.title}>{item.title}</h3>
        <p className={styles.body}>{item.body}</p>
        <div className={styles.dots} role="tablist" aria-label="소식">
          {latest.items.map((it, i) => (
            <button key={it.title} type="button" role="tab" aria-selected={i === at} aria-label={it.title} onClick={() => setAt(i)} />
          ))}
        </div>
        <div className={styles.actions}>
          {at > 0 && (
            <button type="button" className={styles.ghost} onClick={() => setAt(at - 1)}>
              이전
            </button>
          )}
          <button type="button" className={styles.primary} onClick={() => (last ? close() : setAt(at + 1))}>
            {last ? "써 보러 가기" : `다음 (${at + 1}/${latest.items.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}

/** A tiny phone screen acting the feature out on a loop (CSS animations; still frame when motion is reduced). */
function Demo({ kind }: { kind: DemoKind }) {
  const frames: Record<DemoKind, ReactNode> = {
    assistant: (
      <div className={styles.chat}>
        <p className={`${styles.me} ${styles.a1}`}>오늘은 어려운 문제 많이 풀래</p>
        <p className={`${styles.typing} ${styles.a2}`}>
          <i />
          <i />
          <i />
        </p>
        <p className={`${styles.ai} ${styles.a3}`}>좋아~! 실전 3단계·심화로 25문제 모았어!</p>
        <span className={`${styles.chip} ${styles.a4}`}>🪨 새 돌다리: 한국사 어려운 문제 25</span>
        <span className={`${styles.tap} ${styles.a5}`} />
      </div>
    ),
    cram: (
      <div className={styles.chat}>
        <span className={`${styles.file} ${styles.a1}`}>📎 시 암송.pdf</span>
        <p className={`${styles.me} ${styles.a1}`}>내일까지 토씨 하나 안 틀리고 외워야 해</p>
        <p className={`${styles.ai} ${styles.a2}`}>⚡ 벼락치기 돌다리 만드는 중…</p>
        <div className={`${styles.card} ${styles.a3}`}>
          <small>⚡ 벼락치기 · D-1</small>
          <b>국어 수행평가 시 암송</b>
          <span className={styles.bar}>
            <i className={styles.fill} />
          </span>
        </div>
        <p className={`${styles.steps} ${styles.a4}`}>빈칸 → 순서 → 복원 → 본문암기</p>
      </div>
    ),
    minichat: (
      <div className={styles.quiz}>
        <div className={styles.question}>
          <small>8 · 실전 2단계</small>
          <b>4·19 혁명의 결과로 옳은 것은?</b>
          <span />
          <span />
          <span />
        </div>
        <div className={`${styles.mini} ${styles.a1}`}>
          <p className={`${styles.me} ${styles.a2}`}>이런 문제 3개 더 어렵게</p>
          <span className={`${styles.chip} ${styles.a4}`}>📎 실전 3단계에 문제 3개 넣었어요</span>
        </div>
      </div>
    ),
    notes: (
      <div className={styles.notes}>
        <b className={styles.notesTitle}>오답 노트</b>
        <div className={styles.row}>
          <i />
          <span>
            <b>4·19 혁명과 5·16 군사 정변</b>
            <small>
              한국사 · 틀린 문제 <em className={styles.count} />개
            </small>
          </span>
          <span className={styles.retry}>다시 풀기</span>
        </div>
        <span className={`${styles.check} ${styles.a3}`}>✓ 맞혔어요 → 오답에서 빠짐</span>
      </div>
    ),
    exam: (
      <div className={styles.examWrap}>
        <div className={`${styles.exam} ${styles.pulse}`}>
          <b>🔥 시험 D-7 · 직전 모드</b>
          <small>오답 먼저 + 범위 전체 40문제</small>
        </div>
        <span className={`${styles.chip} ${styles.a3}`}>🪨 새 돌다리: 직전 모의고사</span>
        <span className={`${styles.tap} ${styles.a4}`} />
      </div>
    ),
  };
  return frames[kind];
}

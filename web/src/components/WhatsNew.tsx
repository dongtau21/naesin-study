"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { OPEN_PLAN } from "@/lib/plan";
import { OPEN_EVENT, RELEASES, SEEN_KEY, type DemoKind } from "@/lib/whatsNew";
import styles from "./WhatsNew.module.css";
import { AdmissionArt, RestArt, ShopArt } from "./FeatureArt";

/**
 * "이번 업데이트" (10-21 시안 B): 위에 목차 칩(어디든 바로), 기능마다 한 장 + 쓰는 모습이 작은 화면에서 반복,
 * n/전체 · 이전/다음 · 건너뛰기. announce인 최신 묶음만 앱을 열 때 한 번 뜨고, 설정에서 다시 연다 (OPEN_EVENT). 공부 화면 중에는 안 뜬다.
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
          <span className={styles.badge}>이번 업데이트 · {latest.date}</span>
          <button type="button" className={styles.skip} onClick={close}>
            건너뛰기
          </button>
        </header>
        <h2 className={styles.release}>{latest.title}</h2>
        <div className={styles.toc} role="tablist" aria-label="이번 업데이트 목차">
          {latest.items.map((it, i) => (
            <button key={it.title} type="button" role="tab" aria-selected={i === at} data-seen={i < at || undefined} onClick={() => setAt(i)}>
              {it.chip ?? it.title}
            </button>
          ))}
        </div>
        <div className={styles.stage} key={at} aria-hidden="true">
          <Demo kind={item.demo} />
        </div>
        <h3 className={styles.title}>{item.title}</h3>
        <p className={styles.body}>{item.body}</p>
        <div className={styles.actions}>
          {at > 0 && (
            <button type="button" className={styles.ghost} onClick={() => setAt(at - 1)}>
              이전
            </button>
          )}
          <button type="button" className={styles.primary} onClick={() => (last ? (close(), latest.id.endsWith("-plan") && window.dispatchEvent(new Event(OPEN_PLAN))) : setAt(at + 1))}>
            {last ? (latest.id.endsWith("-plan") ? "하루 분량 정하러 가기" : "써 보러 가기") : `다음 (${at + 1}/${latest.items.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}

/** A tiny phone screen acting the feature out on a loop (CSS animations; still frame when motion is reduced). */
export function Demo({ kind }: { kind: DemoKind }) {
  const frames: Record<DemoKind, ReactNode> = {
    plan: (
      <div className={styles.planDemo}>
        <b className={styles.demoHead}>시험까지 계획</b>
        <span className={styles.band}>
          <i className={styles.bandR1} />
          <i style={{ background: "#58cc02", flex: 11 }} />
          <i style={{ background: "#ce82ff", flex: 7 }} />
          <i style={{ background: "#ff9600", flex: 18 }} />
          <i style={{ background: "#ff4b4b", flex: 11 }} />
        </span>
        {[
          { n: "영어", c: "#ff9600", w: 37.5, v: "3돌" },
          { n: "한국사", c: "#ce82ff", w: 50, v: "4돌", move: true },
          { n: "과학", c: "#ffc800", w: 25, v: "2돌" },
        ].map((r) => (
          <span key={r.n} className={styles.slideRow}>
            <b>{r.n}</b>
            <span className={styles.slideTrack} style={{ "--c": r.c } as CSSProperties}>
              <i className={r.move ? styles.slideFillMove : undefined} style={r.move ? undefined : { width: `${r.w}%` }} />
              <em className={r.move ? styles.slideKnobMove : undefined} style={r.move ? undefined : { left: `${r.w}%` }} />
            </span>
            <small style={{ color: r.c }}>{r.move ? <span className={styles.swap}><span className={styles.n6}>4돌</span><span className={styles.n10}>5돌</span></span> : r.v}</small>
          </span>
        ))}
        <span className={styles.planTotal}>
          하루 총 <span className={styles.swap}><span className={styles.n6}>9돌 · 1회독 끝 11/17</span><span className={styles.n10}>10돌 · 1회독 끝 11/12</span></span>
        </span>
      </div>
    ),
    today: (
      <div className={styles.todoDemo}>
        <span className={styles.ringRow}>
          <span className={styles.ring}>
            <b>
              <span className={styles.swap}><span className={styles.n6}>50%</span><span className={styles.n10}>67%</span></span>
            </b>
          </span>
          <span>
            <b>6돌 중 <span className={styles.swap}><span className={styles.n6}>3</span><span className={styles.n10}>4</span></span>돌 끝</b>
            <small>1회독 끝 11/17 예상 · D-54</small>
          </span>
        </span>
        <span className={styles.todoItem} data-done>
          <i style={{ background: "#ce82ff" }} />
          한국사 · 개념 1 · 66~68쪽
        </span>
        <span className={styles.todoItem} data-next>
          <i className={styles.tickIn} />
          한국사 · 개념 2 · 69~71쪽
          <em>지금 하기</em>
        </span>
        <span className={styles.todoItem} data-bonus>
          ★ 보너스 · 어려운 문제 25 <small>할당량 제외</small>
        </span>
      </div>
    ),
    spaced: (
      <div className={styles.chat}>
        <span className={`${styles.spacedCard} ${styles.a1}`}>먼저 5분 · 기억 지키기</span>
        <p className={`${styles.ai} ${styles.a2}`}>모스크바 3국 외상 회의: 최대 (　　)년 신탁 통치 협의</p>
        <span className={`${styles.okChip} ${styles.a3}`}>5 · 정답!</span>
        <span className={`${styles.reviewBtn} ${styles.a4}`}>오늘 꺼 복습 · 액기스 (5분)</span>
      </div>
    ),
    notify: (
      <div className={styles.chat}>
        <span className={`${styles.pushCard} ${styles.a1}`}>
          <b>경성을 명문고로 🔥</b>
          학교 끝났지? 돌 4개. 하나 12분이야. 변명 없음
        </span>
        <span className={`${styles.pushCard} ${styles.a2}`}>
          <b>경성을 명문고로 🔥</b>
          서연한테 12점 지는 중. 오늘 안 하면 더 벌어짐
        </span>
        <span className={`${styles.okChip} ${styles.a3}`}>공부 시작 → 오늘 독촉 끝</span>
      </div>
    ),
    photo: (
      <div className={styles.chat}>
        <span className={`${styles.photoThumb} ${styles.a1}`}>📷 사진 2장</span>
        <span className={`${styles.guess} ${styles.a2}`}>AI가 보기엔: 한국사 Ⅱ-4 4·19 혁명 문제 같아요</span>
        <span className={`${styles.photoGrid} ${styles.a3}`}>
          <b data-main>Ⅱ-4 단원에 넣기</b>
          <b>이 문제 풀어 줘</b>
          <b>벼락치기로 외우기</b>
          <b>다른 단원에 넣기</b>
        </span>
        <span className={`${styles.changeCard} ${styles.a4}`}>+ Ⅱ-4 · 실전 3단계에 문제 3개 <em>풀기</em></span>
      </div>
    ),
    duel: (
      <div className={styles.duelDemo}>
        <div className={styles.vsRow}>
          <b>나</b>
          <span>vs</span>
          <b>서연</b>
        </div>
        <span className={styles.vsTrack}>
          <i className={styles.vsFill} />
        </span>
        <div className={styles.vsRow}>
          <b className={styles.score}>
            <span className={styles.n6}>292점</span>
            <span className={styles.n10}>431점</span>
          </b>
          <b>412점</b>
        </div>
        <span className={`${styles.chip} ${styles.a4}`}>😎 19점 앞서는 중!</span>
      </div>
    ),
    timer: (
      <div className={styles.timerDemo}>
        <span className={styles.dial}>
          <i />
          <b className={styles.clockText}>
            <span className={styles.n6}>24:58</span>
            <span className={styles.n10}>25:00</span>
          </b>
        </span>
        <span className={`${styles.chip} ${styles.a3}`}>🔥 지금 3명이 같이 공부 중</span>
      </div>
    ),
    assistant: (
      <div className={styles.chat}>
        <p className={`${styles.me} ${styles.a1}`}>오늘은 어려운 문제 많이 풀래</p>
        <p className={`${styles.typing} ${styles.a2}`}>
          <i />
          <i />
          <i />
        </p>
        <p className={`${styles.ai} ${styles.a3}`}>좋아~! 실전 3단계·심화로 25문제 모았어!</p>
        <span className={`${styles.changeCard} ${styles.a4}`}>+ 오늘 할 일 보너스 · 어려운 문제 25 <em>되돌리기</em></span>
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
    rest: <RestArt />,
    shop: <ShopArt />,
    admission: <AdmissionArt />,
  };
  return frames[kind];
}

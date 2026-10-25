"use client";

import { TOOLS, type Tab } from "./tools";
import ipsi from "./ipsi.module.css";

/** 입시 센터 홈 (시안 v3 · 바이브온 모바일 홈): 보라 그라데이션 머리 · 메뉴 목록 · 민트 숫자 카드 · 바로가기 2칸. */
export function IpsiHome({ avg, nine, likes, onOpen, onAsk }: { avg: number | null; nine: number | null; likes: number; onOpen: (t: Tab) => void; onAsk: () => void }) {
  return (
    <>
      <section className={ipsi.hero}>
        <small>경성 입시 센터</small>
        <h2>
          나만의 입시 코치,
          <br />내 성적으로 바로
        </h2>
        <p>입학처 입결 찾기부터 합격 가능성 · 수시 · 정시까지 한곳에서 맞춰 봐요</p>
        <button type="button" className={ipsi.heroBtn} onClick={() => onOpen(avg ? "univ" : "calc")}>
          {avg ? "내 성적으로 대학 찾기" : "내 성적 넣고 시작하기"}
        </button>
      </section>

      <nav className={ipsi.menu} aria-label="입시 메뉴">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" onClick={() => onOpen(t.id)}>
            <span className={ipsi.ic} aria-hidden="true">
              {t.icon}
            </span>
            <span>
              <b>{t.name}</b>
              <span>{t.line}</span>
            </span>
            <span className={ipsi.chev} aria-hidden="true">
              ›
            </span>
          </button>
        ))}
        <button type="button" onClick={onAsk}>
          <span className={ipsi.ic} aria-hidden="true">
            💬
          </span>
          <span>
            <b>입시 AI 상담</b>
            <span>내 내신 · 관심 대학을 알고 답해요</span>
          </span>
          <span className={ipsi.chev} aria-hidden="true">
            ›
          </span>
        </button>
      </nav>

      <section className={ipsi.stat}>
        <small>지금 내 내신 평균</small>
        <i>{avg ? "5등급제 · 내 성적에서 계산" : "내 성적에 학기별 등급을 넣으면 떠요"}</i>
        <div className={ipsi.statRow}>
          <strong className={ipsi.num}>{avg ?? "—"}</strong>
          <em>{nine ? `등급 · 9등급제 약 ${nine}` : "등급"}</em>
        </div>
      </section>

      <div className={ipsi.links}>
        <button type="button" onClick={() => onOpen("likes")}>
          <span className={ipsi.ic} aria-hidden="true">
            ⭐
          </span>
          관심 대학 {likes}곳
        </button>
        <button type="button" onClick={() => onOpen("calc")}>
          <span className={ipsi.ic} aria-hidden="true">
            📥
          </span>
          성적 넣기 · 고치기
        </button>
      </div>
    </>
  );
}

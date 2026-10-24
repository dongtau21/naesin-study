"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { EMPTY_SCORES, scoreReport, to9, type Scores } from "@/lib/admission";
import { goBack } from "@/lib/nav";
import { GradeCalc } from "./GradeCalc";
import { JeongsiCheck } from "./JeongsiCheck";
import { Likes } from "./Likes";
import { SusiCheck } from "./SusiCheck";
import { UnivFinder } from "./UnivFinder";
import styles from "./admission.module.css";

export type Tab = "calc" | "univ" | "susi" | "jeongsi" | "likes";
const TABS: { id: Tab; name: string; icon: string }[] = [
  { id: "univ", name: "대학 찾기", icon: "🎓" },
  { id: "calc", name: "내신 계산기", icon: "🧮" },
  { id: "susi", name: "수시 진단", icon: "🧭" },
  { id: "jeongsi", name: "정시 예측", icon: "📝" },
  { id: "likes", name: "관심 대학", icon: "⭐" },
];

/** 입시 화면 틀: 위 내 성적 띠(5등급 평균 · 9등급 환산) + 탭 다섯 개. 성적은 고칠 때마다 계정에 저장 (1초 모아서). */
export function AdmissionScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("univ");
  const [scores, setScores] = useState<Scores | null>(null);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const q = new URLSearchParams(location.search).get("tab");
    let live = true;
    fetch("/api/scores", { cache: "no-store" })
      .then((r) => r.json())
      .then((r: { ok?: boolean; scores?: Scores | null }) => {
        if (!live) return;
        // ?tab=calc 처럼 바로 열기 (기록 탭의 바로 가기)
        if (q && TABS.some((t) => t.id === q)) setTab(q as Tab);
        setScores(r?.scores ?? EMPTY_SCORES);
      })
      .catch(() => live && setScores(EMPTY_SCORES));
    return () => {
      live = false;
    };
  }, []);

  const update = useCallback((next: Scores) => {
    setScores(next);
    setSaved("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      fetch("/api/scores", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) })
        .then((r) => r.json())
        .then((r: { ok?: boolean }) => setSaved(r?.ok ? "saved" : "failed"))
        .catch(() => setSaved("failed"));
    }, 900);
  }, []);

  const report = scores ? scoreReport(scores.terms) : null;
  const avg = report?.all ?? null;

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <button type="button" className={styles.back} aria-label="뒤로" onClick={() => goBack(router)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1>입시</h1>
        <span className={styles.saveState} data-s={saved}>
          {saved === "saving" ? "저장 중…" : saved === "saved" ? "저장됨 ✓" : saved === "failed" ? "저장 실패" : ""}
        </span>
      </header>

      <section className={styles.me}>
        <div>
          <small>내 내신 평균 · 5등급제</small>
          <b>{avg ?? "—"}</b>
        </div>
        <div>
          <small>9등급제로 치면 (대략)</small>
          <b>{avg ? to9(avg) : "—"}</b>
        </div>
        <div>
          <small>관심 대학</small>
          <b>{scores?.likes.length ?? 0}곳</b>
        </div>
        {!avg && scores && (
          <button type="button" className={styles.meCta} onClick={() => setTab("calc")}>
            성적 넣으면 합격 가능성까지 계산해요 ›
          </button>
        )}
      </section>

      <nav className={styles.tabs} role="tablist" aria-label="입시 메뉴">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            <span aria-hidden="true">{t.icon}</span>
            {t.name}
          </button>
        ))}
      </nav>

      {!scores ? (
        <p className={styles.loading}>성적표 불러오는 중…</p>
      ) : tab === "calc" ? (
        <GradeCalc scores={scores} onChange={update} />
      ) : tab === "univ" ? (
        <UnivFinder scores={scores} average={avg} onChange={update} />
      ) : tab === "susi" ? (
        <SusiCheck scores={scores} average={avg} onChange={update} />
      ) : tab === "jeongsi" ? (
        <JeongsiCheck />
      ) : (
        <Likes scores={scores} average={avg} onChange={update} onFind={() => setTab("univ")} />
      )}

      <p className={styles.legal}>
        입결·배치는 대학 입학처 발표·대학어디가 공개 페이지·입시 기사 같은 공개 자료를 검색해서 출처와 함께 보여 줘요. 2025 고1부터 5등급제라 9등급제 입결과 바로 비교하긴 어려워서, 같은 백분위 자리로 바꿔 본 대략적인 값이에요. 지원 전엔 꼭 대학 입학처 모집요강을 확인해요.
      </p>
    </div>
  );
}

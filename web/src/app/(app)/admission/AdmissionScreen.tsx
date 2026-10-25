"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EMPTY_SCORES, scoreReport, to9, type Scores } from "@/lib/admission";
import { AskAi } from "./AskAi";
import { GradeCalc } from "./GradeCalc";
import { IpsiHome } from "./IpsiHome";
import { JeongsiCheck } from "./JeongsiCheck";
import { Prep } from "./Prep";
import { Likes } from "./Likes";
import { SixCards } from "./SixCards";
import { SusiCheck } from "./SusiCheck";
import { UnivFinder } from "./UnivFinder";
import ipsi from "./ipsi.module.css";
import { TOOLS, type Tab } from "./tools";

/**
 * 입시 탭 (10-25 시안 v3, 아래 탭바 새 칸): 홈(바이브온식 메뉴) → 도구 하나씩 (열 때 잠깐 준비 화면). 오른쪽 아래 입시 AI 버튼.
 * 성적은 고칠 때마다 계정에 저장 (1초 모아서). ?tab=calc 처럼 바로 열기.
 */
export function AdmissionScreen() {
  const [tab, setTab] = useState<Tab>("home");
  const [scores, setScores] = useState<Scores | null>(null);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "failed">(
    "idle",
  );
  const [asking, setAsking] = useState(false);
  // 메뉴를 열면 준비 화면이 끝날 때까지 이 도구 대신 Prep (사용자: "조금 로딩하는 척도")
  const [prep, setPrep] = useState<Tab | null>(null);
  const ready = useCallback(() => setPrep(null), []);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const q = new URLSearchParams(location.search).get("tab");
    let live = true;
    fetch("/api/scores", { cache: "no-store" })
      .then((r) => r.json())
      .then((r: { ok?: boolean; scores?: Scores | null }) => {
        if (!live) return;
        if (q && TOOLS.some((t) => t.id === q)) {
          setTab(q as Tab);
          setPrep(q as Tab);
        }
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
      fetch("/api/scores", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(next),
      })
        .then((r) => r.json())
        .then((r: { ok?: boolean }) => setSaved(r?.ok ? "saved" : "failed"))
        .catch(() => setSaved("failed"));
    }, 900);
  }, []);

  const open = (t: Tab) => {
    setTab(t);
    setPrep(t === "home" ? null : t);
    window.scrollTo({ top: 0 });
  };

  const avg = scores ? scoreReport(scores.terms).all : null;
  const tool = TOOLS.find((t) => t.id === tab);

  return (
    <div className={ipsi.root}>
      {/* Pretendard: 입시 센터만 (원본 다섯 사이트 공통 글꼴) */}
      <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        precedence="default"
      />
      <header className={ipsi.bar} data-line={tab !== "home" || undefined}>
        {tool ? (
          <button
            type="button"
            className={ipsi.iconBtn}
            aria-label="입시 홈으로"
            onClick={() => open("home")}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 5l-7 7 7 7"
              />
            </svg>
          </button>
        ) : (
          <span className={ipsi.barGap} />
        )}
        <h1>{tool ? tool.name : "입시 센터"}</h1>
        <span className={ipsi.saved} data-s={saved}>
          {saved === "saving"
            ? "저장 중…"
            : saved === "saved"
              ? "저장됨"
              : saved === "failed"
                ? "저장 실패"
                : ""}
        </span>
      </header>

      {!scores ? (
        <p className={ipsi.loading}>성적표 불러오는 중…</p>
      ) : prep && prep !== "home" ? (
        <Prep tab={prep} onDone={ready} />
      ) : tab === "home" ? (
        <IpsiHome
          avg={avg}
          nine={avg ? to9(avg) : null}
          likes={scores.likes.length}
          onOpen={open}
          onAsk={() => setAsking(true)}
        />
      ) : tab === "univ" ? (
        <UnivFinder
          scores={scores}
          average={avg}
          onChange={update}
          onCalc={() => open("calc")}
        />
      ) : tab === "susi" ? (
        <SusiCheck scores={scores} average={avg} onChange={update} />
      ) : tab === "six" ? (
        <SixCards
          scores={scores}
          average={avg}
          onChange={update}
          onFind={() => open("univ")}
        />
      ) : tab === "jeongsi" ? (
        <JeongsiCheck />
      ) : tab === "likes" ? (
        <Likes
          scores={scores}
          average={avg}
          onChange={update}
          onFind={() => open("univ")}
        />
      ) : (
        <div className={ipsi.legacy}>
          <GradeCalc scores={scores} onChange={update} />
        </div>
      )}

      {!prep && (
        <p className={ipsi.legal}>
          입결·배치는 대학 입학처 발표·대학어디가 공개 페이지·입시 기사 같은
          공개 자료를 검색해서 출처와 함께 보여 줘요. 2025 고1부터 5등급제라
          9등급제 입결과 바로 비교하긴 어려워서, 같은 백분위 자리로 바꿔 본
          대략적인 값이에요. 지원 전엔 꼭 대학 입학처 모집요강을 확인해요.
        </p>
      )}

      <AskAi
        open={asking}
        onOpen={() => setAsking(true)}
        onClose={() => setAsking(false)}
        avg={avg}
        likes={scores?.likes.length ?? 0}
      />
    </div>
  );
}

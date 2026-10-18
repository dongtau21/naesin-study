"use client";

import { useEffect, useState } from "react";
import { liteMode, type LiteMode } from "@/lib/aiLite";
import styles from "./LiteNotice.module.css";

const SEEN = "ai-lite-seen";

/** Once a day: "the main AI's limit is used up, the lighter one is standing in" (the server sets the cookie). */
export function LiteNotice() {
  const [show, setShow] = useState<LiteMode | null>(null);
  useEffect(() => {
    const check = () => {
      const mode = liteMode(document.cookie);
      if (!mode) return;
      try {
        if (localStorage.getItem(SEEN) === `${new Date().toDateString()}:${mode}`) return;
      } catch {}
      setShow(mode);
    };
    const t = setInterval(check, 4000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", check);
    };
  }, []);
  if (!show) return null;
  function close() {
    const mode = show;
    setShow(null);
    try {
      localStorage.setItem(SEEN, `${new Date().toDateString()}:${mode}`);
    } catch {}
  }
  return (
    <div className={styles.notice} role="status">
      <p>
        {show === "backup" ? (
          <>
            <b>⚡ 오늘 기본 AI 한도를 다 써서 한 단계 아래 AI로 바꿨어요</b>
            읽기·문제 만들기·채점은 그대로 돼요. 품질이 아주 조금 낮을 수 있어요. 오후 4~5시에 원래 AI로 돌아와요.
          </>
        ) : (
          <>
            <b>⚡ 오늘 AI 한도를 거의 다 썼어요</b>
            대화·손글씨 읽기는 가벼운 AI가 대신해요. 자료 읽기·문제 만들기·채점은 한도가 남은 AI로만 해요. 오후 4~5시에 다시 채워져요.
          </>
        )}
      </p>
      <button type="button" onClick={close} aria-label="알림 닫기">
        확인
      </button>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { liteOn } from "@/lib/aiLite";
import styles from "./LiteNotice.module.css";

const SEEN = "ai-lite-seen";

/** Once a day: "the main AI's limit is used up, the lighter one is standing in" (the server sets the cookie). */
export function LiteNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const check = () => {
      if (!liteOn(document.cookie)) return;
      try {
        if (localStorage.getItem(SEEN) === new Date().toDateString()) return;
      } catch {}
      setShow(true);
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
    setShow(false);
    try {
      localStorage.setItem(SEEN, new Date().toDateString());
    } catch {}
  }
  return (
    <div className={styles.notice} role="status">
      <p>
        <b>⚡ 오늘 AI 한도를 다 써서 가벼운 AI로 바꿨어요</b>
        대화·손글씨 읽기는 가벼운 AI가 대신해요. 자료 읽기·문제 만들기·서술형 채점은 품질 때문에 오후 4~5시 한도가 다시 차면 원래 AI로 이어서 해요.
      </p>
      <button type="button" onClick={close} aria-label="알림 닫기">
        확인
      </button>
    </div>
  );
}

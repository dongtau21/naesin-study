"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ipsi from "./ipsi.module.css";

/**
 * 입시 AI 상담 (바이브온의 채팅 버튼): 자주 묻는 질문을 고르거나 직접 쓰면 AI 탭이 그 말을 채운 채로 열린다.
 * AI 탭은 내 내신 평균·관심 대학을 알고, 입결이 필요하면 대학 찾기(univ)를 직접 돌린다.
 */
export function AskAi({ open, onOpen, onClose, avg, likes }: { open: boolean; onOpen: () => void; onClose: () => void; avg: number | null; likes: number }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const asks = [
    avg ? `내 내신 ${avg}등급으로 갈 수 있는 대학 알려 줘` : "내신 몇 등급이면 부산대 갈 수 있어?",
    likes ? "관심 대학 중에 어디가 제일 가능성 높아?" : "부산 · 경남에서 공대 입결 좋은 곳 알려 줘",
    "수시 6장은 어떻게 나눠 쓰면 좋아?",
    "학종 준비하려면 지금 뭐부터 해야 돼?",
    "5등급제랑 9등급제 입결은 어떻게 비교해?",
  ];
  const go = (q: string) => q.trim() && router.push(`/teacher?q=${encodeURIComponent(q.trim().slice(0, 200))}`);

  return (
    <>
      {!open && (
        <button type="button" className={ipsi.fab} onClick={onOpen}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d="M12 3C6.9 3 3 6.4 3 10.6c0 2.3 1.2 4.4 3.1 5.8L5.4 20l3.9-2.2c.9.2 1.8.3 2.7.3 5.1 0 9-3.4 9-7.5S17.1 3 12 3Z" />
          </svg>
          입시 AI
        </button>
      )}
      {open && (
        <div className={ipsi.sheet} role="dialog" aria-modal="true" aria-label="입시 AI 상담" onClick={onClose}>
          <div className={ipsi.askBody} onClick={(e) => e.stopPropagation()}>
            <h2>입시 AI에게 물어보기</h2>
            <p>내 내신 · 관심 대학을 알고 답해요. 입결은 입학처 자료를 찾아서 출처와 함께.</p>
            <div className={ipsi.asks}>
              {asks.map((q) => (
                <button key={q} type="button" onClick={() => go(q)}>
                  {q}
                </button>
              ))}
            </div>
            <form
              className={ipsi.askRow}
              onSubmit={(e) => {
                e.preventDefault();
                go(text);
              }}
            >
              <input value={text} onChange={(e) => setText(e.target.value.slice(0, 200))} placeholder="직접 물어보기 (예: 교대 가려면?)" aria-label="질문" />
              <button type="submit">묻기</button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

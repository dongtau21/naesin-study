"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import styles from "./pack.module.css";

type Turn = { role: "me" | "ai"; text: string };

/** Lets any screen of the session say what is on it (the chat's topic) and open the chat from its header. */
export const AskContext = createContext<{ open: () => void; setTopic: (t: string) => void } | null>(null);
export const useAsk = () => useContext(AskContext);

const FAIL: Record<string, string> = {
  quota: "오늘 AI를 너무 많이 써서 쉬는 중이야. 오후 4~5시쯤 다시 열려.",
  rate: "잠깐 몰렸어. 몇 초 뒤에 다시 보내 줘.",
  invalid: "AI 연결에 문제가 있어. 설정의 AI 키를 확인해 줘.",
};

/** 공부 중 언제든 여는 작은 채팅창: 지금 화면(문제·개념)을 알고 대답한다. 아이패드에선 옆에, 폰에선 아래에 뜬다. */
export function MiniChat({ packId, topic, open, onClose }: { packId: string; topic: string; open: boolean; onClose: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [turns, busy]);

  async function send(q: string) {
    const ask = q.trim();
    if (!ask || busy) return;
    const next = [...turns, { role: "me" as const, text: ask }];
    setTurns(next);
    setText("");
    setBusy(true);
    try {
      const res = (await (await fetch("/api/study/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ packId, topic, turns: next }) })).json()) as
        | { ok: true; text: string }
        | { ok: false; reason: string };
      setTurns([...next, { role: "ai", text: res.ok ? res.text : (FAIL[res.reason] ?? "지금은 대답을 못 했어. 다시 보내 줘.") }]);
    } catch {
      setTurns([...next, { role: "ai", text: "인터넷이 끊겼나 봐. 다시 보내 줘." }]);
    }
    setBusy(false);
  }

  if (!open) return null;
  return (
    <aside className={styles.chat} aria-label="AI에게 질문">
      <header className={styles.chatHead}>
        <b>💬 모르는 거 물어보기</b>
        <button type="button" onClick={onClose} aria-label="닫기">
          ✕
        </button>
      </header>
      <div ref={list} className={styles.chatList}>
        {!turns.length && (
          <div className={styles.chatEmpty}>
            <p>지금 화면에 있는 문제·개념을 알고 있어. 막힌 걸 그냥 물어봐!</p>
            {["이거 왜 이렇게 돼?", "더 쉽게 설명해 줘", "헷갈리는 거랑 차이가 뭐야?", "시험엔 어떻게 나와?"].map((s) => (
              <button key={s} type="button" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {turns.map((t, i) => (
          <p key={i} className={t.role === "me" ? styles.chatMe : styles.chatAi}>
            {t.text}
          </p>
        ))}
        {busy && <p className={styles.chatAi}>생각하는 중…</p>}
      </div>
      <form
        className={styles.chatForm}
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="질문 쓰기" enterKeyHint="send" />
        <button type="submit" disabled={busy || !text.trim()}>
          보내기
        </button>
      </form>
    </aside>
  );
}

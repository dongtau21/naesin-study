"use client";

import { PushLink } from "@/components/PushLink";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { streamTurn } from "@/lib/streamTurn";
import styles from "./pack.module.css";

type Link = { label: string; href?: string };
type Turn = { role: "me" | "ai"; text: string; links?: Link[] };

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
  const [working, setWorking] = useState("");
  /** 지금 오고 있는 답 (스트리밍) */
  const [live, setLive] = useState("");
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [turns, busy, live]);

  async function send(q: string) {
    const ask = q.trim();
    if (!ask || busy) return;
    const next = [...turns, { role: "me" as const, text: ask }];
    setTurns(next);
    setText("");
    setBusy(true);
    try {
      const body = { packId, topic, turns: next.map(({ role, text }) => ({ role, text })) };
      const res = await streamTurn<{ ok: true; text: string; done?: Link[]; jobs?: Record<string, unknown>[] }>("/api/study/chat", body, setLive);
      setLive("");
      const after = [...next, { role: "ai" as const, text: res.ok ? res.text : (FAIL[res.reason] ?? "지금은 대답을 못 했어. 다시 보내 줘."), links: res.ok ? res.done : undefined }];
      setTurns(after);
      // "이런 문제 더 만들어 줘" 같은 긴 일: 이어서 바로 하고 버튼으로 알려 준다
      for (const job of res.ok ? (res.jobs ?? []) : []) {
        setWorking("✏️ 문제 만들어서 넣는 중… (20초쯤)");
        const r = (await (await fetch("/api/teacher/job", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(job) })).json().catch(() => null)) as { ok?: boolean; label?: string; href?: string; reason?: string } | null;
        setTurns((t) => [...t, r?.ok ? { role: "ai", text: "다 넣었어! 눌러서 바로 풀어 봐.", links: [{ label: String(r.label), href: r.href }] } : { role: "ai", text: FAIL[String(r?.reason)] ?? "문제를 만들다가 멈췄어. 다시 말해 줄래?" }]);
      }
    } catch {
      setTurns([...next, { role: "ai", text: "인터넷이 끊겼나 봐. 다시 보내 줘." }]);
    }
    setLive("");
    setBusy(false);
    setWorking("");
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
            <p>지금 화면의 문제·개념을 알고 있어. 막힌 걸 묻거나, 문제를 더 만들어 달라고 해!</p>
            {["이거 왜 이렇게 돼?", "더 쉽게 설명해 줘", "이런 문제 3개 더 어렵게 만들어 줘", "방금 설명 내 자료에 저장해 줘"].map((s) => (
              <button key={s} type="button" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={t.role === "me" ? styles.chatMe : styles.chatAi}>
            <p>{t.text}</p>
            {t.links?.map((l) =>
              l.href ? (
                <PushLink key={l.label} href={l.href} className={styles.chatLink}>
                  {l.label}
                </PushLink>
              ) : (
                <span key={l.label} className={styles.chatLink} data-plain>
                  {l.label}
                </span>
              ),
            )}
          </div>
        ))}
        {busy && <p className={styles.chatAi}>{live || working || "생각하는 중…"}</p>}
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

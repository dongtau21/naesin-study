"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { buttonClassName } from "@/components/Button";
import { SetupFrame } from "@/components/SetupFrame";
import { goBack, goForward } from "@/lib/nav";
import { aiMessage, postJson } from "@/lib/setupClient";
import styles from "../setup.module.css";

const STUDIO = "https://aistudio.google.com/apikey";

export function KeyScreen({ edit = false }: { edit?: boolean }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState<string | null>(null);
  // shared by default, but said plainly and easy to untick: it's the friend's own Google limit
  const [share, setShare] = useState(true);
  const sending = useRef(false);

  async function connect() {
    if (!key.trim() || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    const res = await postJson<{ ok: boolean; reason?: string; last4?: string }>("/api/setup/key", { key, share });
    if (res.ok && res.last4) {
      setConnected(res.last4);
      setTimeout(() => (edit ? (router.refresh(), goBack(router)) : goForward(router, "/setup/schedule")), 1000);
      return;
    }
    sending.current = false;
    setBusy(false);
    setError(aiMessage(res.reason === "network" ? "failed" : res.reason));
  }

  return (
    <SetupFrame
      step="key"
      title={
        <>
          AI 열쇠를
          <br />
          연결해요
        </>
      }
      action={{ label: "연결하기", onClick: connect, disabled: !key.trim() || connected !== null, busy }}
      secondary={
        <a href={STUDIO} target="_blank" rel="noopener noreferrer" className={`${buttonClassName("ghost")} ${styles.secondaryLink}`}>
          AI Studio 열기
        </a>
      }
    >
      <p className={styles.lead}>무료예요. 2분이면 끝나요.</p>
      <ol className={styles.steps}>
        <li>구글 AI Studio 열기</li>
        <li>&quot;Create API key&quot; 누르기</li>
        <li>키 복사하기</li>
        <li>아래에 붙여넣기</li>
      </ol>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="ai-key">
          API 키
        </label>
        <input
          id="ai-key"
          className={styles.input}
          type="text"
          data-masked={!shown}
          name="gemini-api-key"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="여기에 붙여넣기"
          enterKeyHint="done"
        />
        <button type="button" className={styles.reveal} aria-label={shown ? "키 가리기" : "키 보기"} onClick={() => setShown((s) => !s)}>
          {shown ? "가리기" : "보기"}
        </button>
      </div>
      <label className={styles.share}>
        <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} disabled={connected !== null} />
        <span>
          <b>우리 그룹 공동 작업에도 내 키 쓰기</b>
          친구들이 올린 자료를 읽고 문제를 만들 때 내 무료 한도를 조금 나눠 써요. 대신 내가 올린 자료도 친구들 한도로 빨리 끝나요. 키는 암호화돼 있어서 아무도 볼 수 없고, 설정에서 언제든 끌 수 있어요.
        </span>
      </label>
      {error && (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {error}
        </p>
      )}
      {connected && (
        <p className={`${styles.message} ${styles.success}`} role="status">
          연결됐어요 …{connected}
        </p>
      )}
    </SetupFrame>
  );
}

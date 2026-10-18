"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SetupFrame } from "@/components/SetupFrame";
import { aiMessage } from "@/lib/setupClient";
import styles from "./prepare.module.css";

type Step = { ok: boolean; reason?: string; made?: number; remaining?: number; busy?: boolean };

const MESSAGES: Record<string, string> = { nokey: "AI 열쇠부터 연결해 주세요." };

/**
 * Makes questions a few concepts at a time while this screen is open (like reading).
 * `preview` shows a fixed state without calling the server (screen gallery).
 */
export function PrepareScreen({ total, preview }: { total: number; preview?: { left: number; made: number; failed?: string } }) {
  const router = useRouter();
  const [left, setLeft] = useState(preview?.left ?? total);
  const [made, setMade] = useState(preview?.made ?? 0);
  const [failed, setFailed] = useState<string | null>(preview?.failed ?? null);
  const [stopped, setStopped] = useState(false);
  const [run, setRun] = useState(0);
  const [failedReason, setFailedReason] = useState<string | null>(null);

  useEffect(() => {
    if (preview) return;
    // Each run has its own flag, so a run left over from a hidden screen can never keep calling the AI.
    let cancelled = false;
    (async () => {
      setFailed(null);
      setFailedReason(null);
      // Failing concepts rest on the server after two tries; these caps are a last guard for this screen.
      let emptyRounds = 0;
      let busyRounds = 0;
      for (;;) {
        let r: Step | null = null;
        try {
          r = (await (await fetch("/api/questions/generate", { method: "POST" })).json()) as Step;
        } catch {}
        if (cancelled) return;
        if (!r?.ok) {
          setFailedReason(r?.reason ?? null);
          setFailed(MESSAGES[r?.reason ?? ""] ?? aiMessage(r?.reason));
          return;
        }
        setMade((n) => n + (r.made ?? 0));
        setLeft(r.remaining ?? 0);
        if (!r.remaining) return;
        if (r.busy) busyRounds++;
        else if (!r.made) emptyRounds++;
        if (emptyRounds >= 4 || busyRounds >= 45) {
          setStopped(true);
          return;
        }
        // Another of my devices (or a friend) is on the same concepts: wait and pick up what's left.
        if (r.busy) await new Promise((res) => setTimeout(res, 4000));
        if (cancelled) return;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [run, preview]);

  const done = left === 0 || stopped;
  const percent = total > 0 ? Math.round(((total - left) / total) * 100) : 100;

  if (stopped && made === 0) {
    return (
      <SetupFrame
        progress={percent}
        progressLabel="문제 만들기"
        title="지금은 문제를 만들지 못했어요"
        action={{
          label: "다시 시도",
          onClick: () => {
            setStopped(false);
            setRun((n) => n + 1);
          },
        }}
      >
        <p className={styles.note}>AI가 만든 문제가 검사를 통과하지 못했어요. 잠시 뒤 다시 시도하거나, 더 선명한 자료를 올려 주세요.</p>
      </SetupFrame>
    );
  }

  if (done) {
    return (
      <SetupFrame
        progress={100}
        progressLabel="문제 만들기"
        title={
          <>
            문제가 준비됐어요
            <br />
            <span className={styles.count}>{made > 0 ? `${made}문제` : "다 만들었어요"}</span>
          </>
        }
        action={{ label: "오늘 계획 짜기", onClick: () => (router.refresh(), router.replace("/today")) }}
      >
        <p className={styles.note}>
          두 번 검사해서 답이 확실한 문제만 남겼어요.
          {left > 0 && ` 개념 ${left}개는 확실한 문제가 안 나와서 다음에 다시 만들어 볼게요.`}
        </p>
      </SetupFrame>
    );
  }

  return (
    <SetupFrame
      progress={percent}
      progressLabel="문제 만들기"
      title={
        <>
          AI가 문제를 만드는 중이에요
          <br />
          <span className={styles.count}>개념 {left}개 남음</span>
        </>
      }
      action={
        failedReason === "nokey"
          ? { label: "AI 열쇠 연결하기", onClick: () => router.push("/setup/key") }
          : failed
            ? { label: "다시 시도", onClick: () => setRun((n) => n + 1) }
            : { label: "만드는 중이에요", onClick: () => {}, busy: true }
      }
    >
      <p className={styles.note}>
        이 화면을 열어두면 계속 만들어요. 나갔다 와도 이어서 해요.
        {made > 0 && ` 지금까지 ${made}문제.`}
      </p>
      {failed && (
        <p className={styles.error} role="alert">
          {failed}
        </p>
      )}
    </SetupFrame>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LiveLog, useSeconds, waitingLine } from "@/components/LiveLog";
import { SetupFrame } from "@/components/SetupFrame";
import { onFailure, RATE_WAIT_MS, whenVisible } from "@/lib/aiLoop";
import { aiMessage } from "@/lib/setupClient";
import styles from "./prepare.module.css";

type Step = { ok: boolean; reason?: string; made?: number; remaining?: number; busy?: boolean; names?: string[] };
type Live = { since: number; avgMs: number | null; retry: number; wait: "retry" | "rate" | "busy" | null; until: number; last: string[]; lastMade: number };
const PHASES = ["개념 다시 읽어보는 중", "OX·객관식 만드는 중", "빈칸·심화 문제 만드는 중", "서술형과 채점 기준 쓰는 중", "다른 AI가 답 맞는지 검사하는 중"];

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
  const [live, setLive] = useState<Live>({ since: 0, avgMs: null, retry: 0, wait: null, until: 0, last: [], lastMade: 0 });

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
      let retry = 0;
      const times: number[] = [];
      const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
      for (;;) {
        const since = Date.now();
        setLive((l) => ({ ...l, since }));
        let r: Step | null = null;
        try {
          r = (await (await fetch("/api/questions/generate", { method: "POST" })).json()) as Step;
        } catch {}
        if (cancelled) return;
        if (!r?.ok) {
          // screen off / slow AI: retry quietly; per-minute limit: wait it out; anything else: tell the user
          const next = onFailure(r?.reason, retry);
          if (next === "stop") {
            setFailedReason(r?.reason ?? null);
            setFailed(MESSAGES[r?.reason ?? ""] ?? aiMessage(r?.reason));
            return;
          }
          if (next === "retry") retry += 1;
          const ms = next === "rate" ? RATE_WAIT_MS : 4000;
          setLive((l) => ({ ...l, retry, wait: next, until: Date.now() + ms }));
          await wait(ms);
          await whenVisible();
          if (cancelled) return;
          continue;
        }
        retry = 0;
        if (!r.busy) times.push(Date.now() - since);
        const step = r;
        setLive((l) => ({
          ...l,
          retry: 0,
          wait: step.busy ? "busy" : null,
          avgMs: times.length ? times.reduce((a, b) => a + b, 0) / times.length : l.avgMs,
          last: step.names?.length ? step.names : l.last,
          lastMade: step.names?.length ? (step.made ?? 0) : l.lastMade,
        }));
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
        if (r.busy) await wait(4000);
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
      {!failed && <PrepareLive left={left} made={made} live={live} />}
      <p className={styles.note}>이 화면을 열어두면 계속 만들어요. 화면이 꺼지거나 나갔다 와도 이어서 해요.</p>
      {failed && (
        <p className={styles.error} role="alert">
          {failed}
        </p>
      )}
    </SetupFrame>
  );
}

/** The live log: concepts done so far, the batch being made now (seconds + what it's doing), time left. */
function PrepareLive({ left, made, live }: { left: number; made: number; live: Live }) {
  const secs = useSeconds(live.since);
  const waitLeft = Math.max(0, Math.ceil((live.until - live.since) / 1000) - secs);
  const waiting = waitingLine(live.wait, live.retry, waitLeft);
  const batches = Math.ceil(left / 3);
  const etaMin = Math.max(1, Math.round((batches * (live.avgMs ?? 50_000) - secs * 1000) / 60_000));
  return (
    <LiveLog
      done={made > 0 ? `지금까지 ${made}문제 만들었어요${live.last.length ? ` · 방금: ${live.last.join(", ")} → ${live.lastMade}문제` : ""}` : null}
      doing={waiting ? waiting.doing : `개념 ${Math.min(3, left)}개로 문제 만드는 중`}
      detail={waiting ? waiting.detail : secs > 90 ? "문제가 많아서 조금 걸려요. 그래도 잘 만들고 있어요." : PHASES[Math.min(PHASES.length - 1, Math.floor(secs / 12))]}
      secs={waiting ? 0 : secs}
      next={left > 3 ? `다음: 남은 개념 ${left - 3}개` : null}
      eta={`남은 시간 약 ${etaMin}분`}
    />
  );
}

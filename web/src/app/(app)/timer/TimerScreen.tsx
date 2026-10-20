"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { goBack } from "@/lib/nav";
import { SUBJECTS } from "@/lib/setup";
import type { Live } from "@/lib/server/duels";
import { setStudying } from "@/lib/update";
import base from "../settings/settings.module.css";
import styles from "./timer.module.css";

const CHOICES = [...SUBJECTS.map((s) => ({ id: s.id as string, name: s.name, color: s.color })), { id: "etc", name: "기타", color: "#8a8a8a" }];
const BEAT = 60_000;

type Info = { live: Live[] | null; minutes: Record<string, number> };

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
};

/**
 * 열품타처럼: 과목 고르고 시작 → 1분마다 기록(연속·기록·친구 점수에 그대로) + 친구들에게 "지금 공부 중 🔥".
 * 앱을 나가면 자동으로 멈춘다(정직한 시간). 켜 둔 동안 화면이 꺼지지 않게.
 */
export function TimerScreen() {
  const router = useRouter();
  const [subject, setSubject] = useState("korean_history");
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState<string | null>(null);
  const [info, setInfo] = useState<Info>({ live: null, minutes: {} });
  const [now, setNow] = useState(() => Date.now());
  const since = useRef(0); // when the current run started (ms)
  const banked = useRef(0); // time from earlier runs this session
  const sent = useRef(0); // how much of the total is already recorded
  const lock = useRef<{ release: () => Promise<void> } | null>(null);

  async function load() {
    const r = (await (await fetch("/api/timer", { cache: "no-store" })).json().catch(() => null)) as ({ ok: boolean } & Info) | null;
    if (r?.ok) setInfo({ live: r.live, minutes: r.minutes });
  }
  useEffect(() => {
    const t = setTimeout(load, 0);
    const poll = setInterval(load, 30_000);
    return () => {
      clearTimeout(t);
      clearInterval(poll);
    };
  }, []);

  const total = () => banked.current + (running ? Date.now() - since.current : 0);

  /** Record what isn't recorded yet (and say "studying now", or stop saying it). */
  function send(stop: boolean) {
    const t = total();
    const ms = t - sent.current;
    sent.current = t;
    return fetch("/api/timer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subject, ms, stop }), keepalive: true }).catch(() => {});
  }

  // tick, heartbeat, wake lock, auto-pause when the app is left
  useEffect(() => {
    if (!running) return;
    setStudying(true);
    const tick = setInterval(() => {
      setElapsed(total());
      setNow(Date.now());
    }, 500);
    const beat = setInterval(() => send(false), BEAT);
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock.current = l)).catch(() => {});
    const away = () => {
      if (document.visibilityState === "hidden") pause("앱을 나가서 멈췄어요. 돌아왔으면 다시 시작!");
    };
    document.addEventListener("visibilitychange", away);
    return () => {
      clearInterval(tick);
      clearInterval(beat);
      document.removeEventListener("visibilitychange", away);
      lock.current?.release().catch(() => {});
      lock.current = null;
      setStudying(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restarts only when running flips
  }, [running]);

  function start() {
    since.current = Date.now();
    setPaused(null);
    setRunning(true);
    send(false);
  }
  function pause(why: string | null = null) {
    if (!running) return;
    banked.current = total();
    setRunning(false);
    setElapsed(banked.current);
    setPaused(why);
    send(true).then(load);
  }
  function finish() {
    if (running) pause();
    banked.current = 0;
    sent.current = 0;
    setElapsed(0);
    setPaused(null);
  }

  const pick = CHOICES.find((c) => c.id === subject)!;
  const todayAll = Object.values(info.minutes).reduce((n, m) => n + m, 0);
  const others = (info.live ?? []).filter((l) => !l.is_me);

  return (
    <div className={base.screen}>
      <header className={base.header}>
        <button type="button" className={base.back} aria-label="뒤로" onClick={() => (running ? pause() : null, goBack(router))}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1 className={base.title}>공부 타이머</h1>
      </header>

      <div className={styles.subjects} role="radiogroup" aria-label="과목">
        {CHOICES.map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={subject === c.id} disabled={running} style={{ "--c": c.color } as CSSProperties} onClick={() => setSubject(c.id)}>
            {c.name}
          </button>
        ))}
      </div>

      <section className={styles.dial} data-running={running || undefined} style={{ "--c": pick.color } as CSSProperties} aria-live="off">
        <span className={styles.ring} aria-hidden="true" />
        <b className={styles.time}>{clock(elapsed)}</b>
        <small>
          {pick.name} · 오늘 {pick.name} {(info.minutes[subject] ?? 0) + Math.floor((elapsed - sent.current) / 60000)}분 · 전체 {todayAll}분
        </small>
      </section>
      {paused && <p className={styles.paused}>{paused}</p>}

      <div className={styles.controls}>
        {running ? (
          <button type="button" className={styles.pause} onClick={() => pause()}>
            ⏸ 잠깐 멈춤
          </button>
        ) : (
          <button type="button" className={styles.start} style={{ "--c": pick.color } as CSSProperties} onClick={start}>
            ▶ {elapsed ? "이어서" : "시작"}
          </button>
        )}
        {elapsed > 0 && (
          <button type="button" className={styles.finish} onClick={finish}>
            끝 ({Math.max(1, Math.round(elapsed / 60000))}분 기록됨)
          </button>
        )}
      </div>
      <p className={styles.note}>1분마다 기록돼요 → 연속일·기록·친구 대결 점수에 그대로. 앱을 나가면 자동으로 멈춰요.</p>

      <section className={styles.friends} aria-label="지금 공부 중인 친구">
        <b>{others.length ? `🔥 지금 ${others.length}명이 같이 공부 중` : "지금은 나만 공부 중 — 친구들 찔러 볼까?"}</b>
        <ul>
          {others.map((l) => (
            <li key={l.id} style={{ "--c": CHOICES.find((c) => c.id === l.subject)?.color ?? "#8a8a8a" } as CSSProperties}>
              <i aria-hidden="true" />
              <span>{l.name}</span>
              <small>
                {CHOICES.find((c) => c.id === l.subject)?.name ?? "기타"} · {Math.max(1, Math.floor((now - Date.parse(l.started_at)) / 60000))}분째
              </small>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

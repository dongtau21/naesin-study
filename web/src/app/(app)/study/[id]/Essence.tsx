"use client";

import { useState } from "react";
import pack from "./pack.module.css";

type Look = { button: string; card: string; title: string; list: string };
const PACK_LOOK: Look = { button: pack.essenceButton, card: pack.card, title: pack.cardTitle, list: pack.examples };

/** 오늘 꺼 복습의 ✨ AI 액기스: 오늘 배운 것 중 꼭 외울 것·헷갈리는 것·시험 포인트 (하루 한 번, 기기에 저장). */
export function Essence({ id, look = PACK_LOOK }: { id: string; look?: Look }) {
  type E = { points: string[]; traps: string[]; exam: string[] };
  const [e, setE] = useState<E | null>(() => {
    try {
      const raw = typeof window === "undefined" ? null : localStorage.getItem(`essence:${id}`);
      return raw ? (JSON.parse(raw) as E) : null;
    } catch {
      return null;
    }
  });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function load() {
    setBusy(true);
    setFailed(false);
    const r = (await (await fetch("/api/plan/essence", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) })).json().catch(() => null)) as ({ ok: boolean } & E) | null;
    setBusy(false);
    if (!r?.ok) return setFailed(true);
    const got = { points: r.points, traps: r.traps, exam: r.exam };
    setE(got);
    try {
      localStorage.setItem(`essence:${id}`, JSON.stringify(got));
    } catch {}
  }
  if (!e)
    return (
      <button type="button" className={look.button} onClick={load} disabled={busy}>
        {busy ? "✨ AI가 오늘 배운 걸 액기스로 뽑는 중…" : failed ? "다시 시도 — ✨ AI 액기스 정리 보기" : "✨ AI 액기스 정리 보기 (오늘 배운 것만)"}
      </button>
    );
  return (
    <div className={look.card}>
      <b className={look.title}>✨ 오늘의 액기스</b>
      <ul className={look.list}>
        {e.points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {e.traps.length > 0 && (
        <>
          <b className={look.title}>⚠️ 헷갈리는 것</b>
          <ul className={look.list}>
            {e.traps.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </>
      )}
      {e.exam.length > 0 && (
        <>
          <b className={look.title}>📝 시험엔 이렇게</b>
          <ul className={look.list}>
            {e.exam.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

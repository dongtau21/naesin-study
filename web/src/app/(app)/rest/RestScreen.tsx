"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Flame } from "@/components/Streak";
import { postRest } from "@/components/RestTicket";
import { goBack, goForward } from "@/lib/nav";
import { REST_BLOCK_TEXT, type RestBlock } from "@/lib/rest";
import { studyDate } from "@/lib/setup";
import styles from "./rest.module.css";

type Info = { today: boolean; total: number; free: number; extra: number; block: RestBlock; streak: number; studied: boolean; dday: number | null };

/**
 * 휴식권 B (알림에서 바로): "5분만"을 먼저 크게 권하고, 정말 힘들면 휴식권으로 연속일을 지킨다.
 * 이미 공부했거나 쉬는 날이면 그에 맞는 한마디만.
 */
export function RestScreen() {
  const router = useRouter();
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/rest?full=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((r: { ok?: boolean } & Info) => live && r?.ok && setInfo(r))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  async function use() {
    setBusy(true);
    setError(null);
    const r = await postRest("use");
    setBusy(false);
    if (!r.ok) return setError(r.reason && r.reason in REST_BLOCK_TEXT ? REST_BLOCK_TEXT[r.reason as keyof typeof REST_BLOCK_TEXT] : "저장하지 못했어요. 다시 눌러 주세요.");
    setInfo((i) => (i ? { ...i, today: true, total: r.state?.total ?? i.total } : i));
  }

  const blocked = info?.block && info.block !== "used" ? REST_BLOCK_TEXT[info.block] : null;
  const spaced = `/study/r-spaced-${studyDate(new Date())}`;

  return (
    <div className={styles.screen}>
      <button type="button" className={styles.close} aria-label="닫기" onClick={() => goBack(router)}>
        ✕
      </button>
      <div className={styles.hero} data-rest={info?.today || undefined}>
        <span className={styles.icon} aria-hidden="true">
          {info?.today ? "😴" : info?.studied ? "🔥" : "🎫"}
        </span>
        <h1 className={styles.title}>{!info ? "잠깐만요…" : info.today ? "오늘은 푹 쉬어요" : info.studied ? "오늘 불꽃은 지켰어요!" : "오늘 하루 쉬어 갈래?"}</h1>
        <p className={styles.sub}>
          {!info
            ? ""
            : info.today
              ? "🔥 연속일은 그대로예요. 남은 돌은 내일 목록으로 넘어가요. 내일 봐요!"
              : info.studied
                ? "15분을 넘겨서 연속일이 이어졌어요. 남은 돌 하나만 더 해 볼까요?"
                : `아직 0돌이에요. 5분이라도 하면 🔥 ${info.streak + 1}일이 되고, 정말 힘들면 휴식권으로 지킬 수 있어요.`}
        </p>
      </div>

      {info && (
        <div className={styles.stats}>
          <div>
            <b className={styles.fire}>
              <Flame lit={info.studied || info.today} size={22} /> {info.streak}
            </b>
            <small>연속일</small>
          </div>
          <div>
            <b>{info.total}장</b>
            <small>이번 달 휴식권</small>
          </div>
          <div>
            <b className={styles.dday}>{info.dday === null ? "—" : info.dday === 0 ? "D-day" : `D-${info.dday}`}</b>
            <small>시험</small>
          </div>
        </div>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {info && !info.today && (
        <div className={styles.actions}>
          <button type="button" className={styles.go} onClick={() => goForward(router, info.studied ? "/plan" : spaced)}>
            {info.studied ? "한 돌 더 하기" : "5분만 하기 (기억 지키기)"}
          </button>
          {!info.studied && (
            <button type="button" className={styles.rest} onClick={use} disabled={busy || !!blocked}>
              {busy ? "쓰는 중…" : "휴식권 쓰기 · 내일로 넘기기"}
            </button>
          )}
          <p className={styles.note}>{blocked ?? (info.free > 0 ? `무료 ${info.free}장${info.extra ? ` + 산 것 ${info.extra}장` : ""} · 다음 달 1일에 2장 다시 생겨요` : `산 휴식권 ${info.extra}장`)}</p>
        </div>
      )}
      {info?.today && (
        <div className={styles.actions}>
          <button type="button" className={styles.go} onClick={() => goForward(router, "/")}>
            홈으로
          </button>
        </div>
      )}
    </div>
  );
}

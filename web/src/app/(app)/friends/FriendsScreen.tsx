"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { goBack } from "@/lib/nav";
import { QUEST_PER_PERSON, type Friend } from "@/lib/friends";
import base from "../settings/settings.module.css";
import styles from "./friends.module.css";

type Tab = "today" | "week";

/** 친구: who studied today (찌르기 the ones who didn't), this week's ranking, and the group's weekly quest. */
export function FriendsScreen({ board }: { board: Friend[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("today");
  const [poked, setPoked] = useState<Set<string>>(() => new Set(board.filter((f) => f.poked_today).map((f) => f.id)));
  const [failed, setFailed] = useState<string | null>(null);

  const goal = QUEST_PER_PERSON * board.length;
  const solved = board.reduce((n, f) => n + f.week_answers, 0);
  const ranking = [...board].sort((a, b) => b.week_answers - a.week_answers || b.week_minutes - a.week_minutes);
  const friends = board.filter((f) => !f.is_me);

  async function poke(f: Friend) {
    setFailed(null);
    setPoked((s) => new Set(s).add(f.id));
    try {
      const res = (await (await fetch("/api/friends/poke", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: f.id }) })).json()) as { ok: boolean };
      if (!res.ok) throw new Error();
    } catch {
      setPoked((s) => {
        const n = new Set(s);
        n.delete(f.id);
        return n;
      });
      setFailed(f.id);
    }
  }

  return (
    <div className={base.screen}>
      <header className={base.header}>
        <button type="button" className={base.back} aria-label="뒤로" onClick={() => goBack(router)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1 className={base.title}>친구</h1>
      </header>

      <section className={styles.quest} aria-label="이번 주 같이 하는 퀘스트">
        <div>
          <b>이번 주 같이 {goal}문제</b>
          <span>
            {solved}/{goal}
          </span>
        </div>
        <div className={styles.questBar} role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(solved, goal)}>
          <i style={{ width: `${Math.min(100, Math.round((solved / Math.max(1, goal)) * 100))}%` }} />
        </div>
        <p>{solved >= goal ? "퀘스트 달성! 다들 미쳤다" : `${goal - solved}문제 남았어요. 한 사람이 ${Math.ceil((goal - solved) / Math.max(1, board.length))}문제씩!`}</p>
      </section>

      <div className={styles.tabs} role="tablist">
        <button type="button" role="tab" aria-selected={tab === "today"} onClick={() => setTab("today")}>
          오늘
        </button>
        <button type="button" role="tab" aria-selected={tab === "week"} onClick={() => setTab("week")}>
          주간 순위
        </button>
      </div>

      {tab === "today" ? (
        <ul className={styles.list}>
          {friends.length === 0 && <li className={styles.empty}>아직 같은 학교·학년 친구가 없어요. 설정 → 관리자 패널에서 초대해요.</li>}
          {friends.map((f) => {
            const state = f.finished ? "완주" : f.today_minutes >= 15 ? "오늘 했음" : f.today_minutes > 0 ? `${f.today_minutes}분` : "아직 0분";
            return (
              <li key={f.id} className={styles.row}>
                <div className={styles.who}>
                  <b>{f.name}</b>
                  <span>🔥 {f.streak}일 연속</span>
                </div>
                <span className={styles.chip} data-tone={f.finished ? "good" : f.today_minutes >= 15 ? "ok" : "none"}>
                  {state}
                </span>
                {f.today_minutes < 15 && (
                  <button type="button" className={styles.poke} onClick={() => poke(f)} disabled={poked.has(f.id)}>
                    {poked.has(f.id) ? "찔렀어요" : "👉 찌르기"}
                  </button>
                )}
                {failed === f.id && (
                  <p className={styles.error} role="alert">
                    못 찔렀어요. 다시 눌러 주세요.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <ol className={styles.list}>
          {ranking.map((f, i) => (
            <li key={f.id} className={styles.row} data-me={f.is_me || undefined}>
              <span className={styles.rank} data-top={i < 3 || undefined}>
                {i + 1}
              </span>
              <div className={styles.who}>
                <b>
                  {f.name}
                  {f.is_me ? " (나)" : ""}
                </b>
                <span>
                  {f.week_minutes}분 · 정답 {f.week_answers ? Math.round((f.week_correct / f.week_answers) * 100) : 0}%
                </span>
              </div>
              <b className={styles.score}>{f.week_answers}문제</b>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

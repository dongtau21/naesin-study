"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PushLink } from "@/components/PushLink";
import { goBack } from "@/lib/nav";
import { catchUpStones, QUEST_PER_PERSON, type Friend } from "@/lib/friends";
import { SUBJECTS } from "@/lib/setup";
import type { Duel, LeagueRow, Live } from "@/lib/server/duels";
import base from "../settings/settings.module.css";
import styles from "./friends.module.css";

type Tab = "today" | "duel" | "league";

export const TIERS = [
  { name: "브론즈", color: "#cd7f32" },
  { name: "실버", color: "#a8b2bd" },
  { name: "골드", color: "#ffc800" },
  { name: "사파이어", color: "#1cb0f6" },
  { name: "루비", color: "#ff4b4b" },
  { name: "에메랄드", color: "#2ec4b6" },
  { name: "다이아", color: "#ce82ff" },
];
const subjectName = (id: string) => SUBJECTS.find((s) => s.id === id)?.name ?? "기타";
const subjectColor = (id: string) => SUBJECTS.find((s) => s.id === id)?.color ?? "#777";

/**
 * 친구: 지금 공부 중(실시간), 오늘(찌르기), ⚔️ 1:1 주간 대결, 🏆 그룹 리그(월요일마다 승급·강등).
 * 점수 = 그 주 공부 분 + 맞힌 문제 × 2. 대결·리그·실시간은 SQL 0024 전엔 안내만.
 */
export function FriendsScreen({ board, live, duels, league, monday }: { board: Friend[]; live: Live[] | null; duels: Duel[] | null; league: LeagueRow[] | null; monday: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("today");
  const [poked, setPoked] = useState<Set<string>>(() => new Set(board.filter((f) => f.poked_today).map((f) => f.id)));
  const [failed, setFailed] = useState<string | null>(null);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const now = useNow();

  const goal = QUEST_PER_PERSON * board.length;
  const solved = board.reduce((n, f) => n + f.week_answers, 0);
  const friends = board.filter((f) => !f.is_me);
  const studying = (live ?? []).filter((l) => !l.is_me);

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

  async function duel(body: object, method: "POST" | "PATCH") {
    setBusy(true);
    await fetch("/api/friends/duel", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
    setBusy(false);
    router.refresh();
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

      {live && (
        <section className={styles.live} aria-label="지금 공부 중">
          <div className={styles.liveHead}>
            <b>{studying.length ? `지금 ${studying.length}명 공부 중` : "지금 공부 중인 친구가 없어요"}</b>
            <PushLink href="/timer" className={styles.liveTimer}>
              나도 켜기
            </PushLink>
          </div>
          {friends.length > 0 && (
            <ul className={styles.faces}>
              {[...studying.map((l) => ({ id: l.id, name: l.name, on: l })), ...friends.filter((f) => !studying.some((l) => l.id === f.id)).map((f) => ({ id: f.id, name: f.name, on: null }))].map((p) => (
                <li key={p.id} data-on={!!p.on || undefined} style={{ "--c": p.on ? subjectColor(p.on.subject) : "#e5e5e5" } as React.CSSProperties}>
                  <span className={styles.face} aria-hidden="true">
                    {p.name.slice(0, 1)}
                  </span>
                  <b>{p.name}</b>
                  <small>{p.on ? `${subjectName(p.on.subject)} ${Math.max(1, Math.floor((now - Date.parse(p.on.started_at)) / 60000))}분` : "쉬는 중"}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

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
        <button type="button" role="tab" aria-selected={tab === "duel"} onClick={() => setTab("duel")}>
          대결
          {!!duels?.some((d) => d.week === monday && d.status === "pending" && !d.i_sent) && <i className={styles.dot} aria-label="받은 대결" />}
        </button>
        <button type="button" role="tab" aria-selected={tab === "league"} onClick={() => setTab("league")}>
          리그
        </button>
      </div>

      {tab === "today" && (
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
      )}

      {tab === "duel" &&
        (duels === null ? (
          <p className={styles.empty}>대결은 관리자가 SQL 0024를 실행하면 열려요.</p>
        ) : (
          <DuelTab duels={duels} friends={friends} monday={monday} now={now} sent={sent} busy={busy} onChallenge={(id) => (setSent((s) => new Set(s).add(id)), duel({ to: id }, "POST"))} onAnswer={(id, accept) => duel({ id, accept }, "PATCH")} />
        ))}

      {tab === "league" &&
        (league === null ? (
          <p className={styles.empty}>리그는 관리자가 SQL 0024를 실행하면 열려요.</p>
        ) : (
          <LeagueTab rows={league} />
        ))}
    </div>
  );
}

/** Ticks once a minute (minutes studied, days left). */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function DuelTab({ duels, friends, monday, now, sent, busy, onChallenge, onAnswer }: { duels: Duel[]; friends: Friend[]; monday: string; now: number; sent: Set<string>; busy: boolean; onChallenge: (id: string) => void; onAnswer: (id: number, accept: boolean) => void }) {
  const thisWeek = duels.filter((d) => d.week === monday && d.status !== "declined");
  const incoming = thisWeek.filter((d) => d.status === "pending" && !d.i_sent);
  const live = thisWeek.filter((d) => d.status === "accepted");
  const waiting = thisWeek.filter((d) => d.status === "pending" && d.i_sent);
  const past = duels.filter((d) => d.week < monday && d.status === "accepted");
  const result = (d: Duel) => (d.my_score > d.their_score ? "win" : d.my_score < d.their_score ? "lose" : "draw");
  let streak = 0;
  for (const d of past) {
    if (result(d) !== "win") break;
    streak++;
  }
  const wins = past.filter((d) => result(d) === "win").length;
  const busyWith = new Set(thisWeek.map((d) => d.other));
  const end = Date.parse(`${monday}T00:00:00+09:00`) + 7 * 86_400_000;
  const left = Math.max(0, Math.ceil((end - now) / 86_400_000));

  return (
    <div className={styles.duels}>
      <p className={styles.rule}>
        한 주(월~일) 동안 <b>공부 분 + 맞힌 문제 × 2</b>로 겨뤄요. 이번 주 {left}일 남음
        {past.length ? ` · 지난 전적 ${wins}승 ${past.length - wins}패${streak >= 2 ? ` · 🔥 ${streak}연승 중` : ""}` : ""}
      </p>

      {incoming.map((d) => (
        <div key={d.id} className={styles.incoming}>
          <b>{d.other_name}이(가) 이번 주 대결을 신청했어요!</b>
          <div>
            <button type="button" className={styles.accept} disabled={busy} onClick={() => onAnswer(d.id, true)}>
              받아 줄게
            </button>
            <button type="button" className={styles.decline} disabled={busy} onClick={() => onAnswer(d.id, false)}>
              이번엔 패스
            </button>
          </div>
        </div>
      ))}

      {live.map((d) => {
        const total = Math.max(1, d.my_score + d.their_score);
        const ahead = d.my_score - d.their_score;
        return (
          <div key={d.id} className={styles.vs}>
            <div className={styles.vsTop}>
              <div className={styles.vsSide} data-me>
                <span className={styles.face} aria-hidden="true">
                  나
                </span>
                <b>나</b>
                <strong>{d.my_score}</strong>
              </div>
              <b className={styles.vsMark}>VS</b>
              <div className={styles.vsSide}>
                <span className={styles.face} aria-hidden="true">
                  {d.other_name.slice(0, 1)}
                </span>
                <b>{d.other_name}</b>
                <strong>{d.their_score}</strong>
              </div>
            </div>
            <div className={styles.vsBar} aria-label={`나 ${d.my_score}점, ${d.other_name} ${d.their_score}점`}>
              <i style={{ width: `${(d.my_score / total) * 100}%` }} />
            </div>
            <p className={styles.vsLine}>
              {ahead > 0 ? `${ahead}점 앞서는 중 · 이대로 지켜요` : ahead < 0 ? `${-ahead}점 뒤 · 돌 ${catchUpStones(-ahead)}개쯤이면 따라잡아요` : "동점! 지금 하나 풀면 앞서요"} · {left}일 남음
            </p>
          </div>
        );
      })}

      {waiting.map((d) => (
        <p key={d.id} className={styles.waiting}>
          ⏳ {d.other_name}이(가) 받아 주길 기다리는 중
        </p>
      ))}

      <b className={styles.subhead}>대결 신청하기</b>
      <ul className={styles.list}>
        {friends.length === 0 && <li className={styles.empty}>같이 겨룰 친구가 아직 없어요.</li>}
        {friends.map((f) => (
          <li key={f.id} className={styles.row}>
            <div className={styles.who}>
              <b>{f.name}</b>
              <span>이번 주 {f.week_minutes}분 · {f.week_correct}문제 맞힘</span>
            </div>
            <button type="button" className={styles.poke} disabled={busy || busyWith.has(f.id) || sent.has(f.id)} onClick={() => onChallenge(f.id)}>
              {busyWith.has(f.id) || sent.has(f.id) ? "대결 중" : "신청"}
            </button>
          </li>
        ))}
      </ul>

      {past.length > 0 && (
        <>
          <b className={styles.subhead}>지난 대결</b>
          <ul className={styles.list}>
            {past.map((d) => (
              <li key={d.id} className={styles.row}>
                <span className={styles.result} data-r={result(d)}>
                  {{ win: "승", lose: "패", draw: "무" }[result(d)]}
                </span>
                <div className={styles.who}>
                  <b>vs {d.other_name}</b>
                  <span>
                    {d.week.slice(5).replace("-", "/")} 주 · {d.my_score} : {d.their_score}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function LeagueTab({ rows }: { rows: LeagueRow[] }) {
  const me = rows.find((r) => r.is_me);
  const tier = TIERS[me?.tier ?? 0];
  const n = rows.length;
  return (
    <div className={styles.duels}>
      <div className={styles.tier} style={{ "--c": tier.color } as React.CSSProperties}>
        <span aria-hidden="true">🏆</span>
        <div>
          <b>{tier.name} 리그</b>
          <small>월요일마다 정산: 1~3등 승급{n >= 6 ? ", 아래 3명 강등" : ""} · 점수 = 공부 분 + 맞힌 문제 × 2</small>
        </div>
      </div>
      <ol className={styles.board}>
        {rows.map((r, i) => (
          <li key={r.id} className={styles.boardRow} data-me={r.is_me || undefined} data-zone={i < 3 && r.score > 0 ? "up" : n >= 6 && i >= n - 3 ? "down" : undefined} data-cut={(i === 2 && n > 3) || undefined} data-drop={(n >= 6 && i === n - 3) || undefined}>
            <span className={styles.rank} data-top={i < 3 || undefined}>
              {i + 1}
            </span>
            <div className={styles.who}>
              <b>
                {r.name}
                {r.is_me ? " (나)" : ""}
              </b>
              <span style={{ color: TIERS[r.tier].color }}>{TIERS[r.tier].name}</span>
            </div>
            <b className={styles.score}>{r.score}점</b>
          </li>
        ))}
      </ol>

    </div>
  );
}

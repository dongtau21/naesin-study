"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button";
import { PushLink } from "@/components/PushLink";
import { KIND_META, type MaterialKind } from "@/lib/materials";
import { goBack } from "@/lib/nav";
import type { Activity, MaterialRow } from "@/lib/server/admin";
import type { Report } from "@/lib/server/reports";
import base from "../settings.module.css";
import styles from "./admin.module.css";

type PoolHealth = { id: string; label: string; state: "ok" | "limit" | "error"; ms: number; note?: string };
type GeminiHealth = { model: string; state: "ok" | "limit" | "minute" | "missing" | "error"; ms: number };

const STATE: Record<string, { text: string; tone: "good" | "warn" | "bad" | "mute" }> = {
  ok: { text: "됨", tone: "good" },
  limit: { text: "오늘 한도 끝", tone: "warn" },
  minute: { text: "1분 한도 (곧 풀림)", tone: "warn" },
  missing: { text: "이 키로는 못 씀", tone: "mute" },
  error: { text: "안 됨", tone: "bad" },
};
const MATERIAL_STATE: Record<string, string> = { uploading: "올리다 멈춤", ready: "읽기 전", reading: "읽는 중", done: "다 읽음", failed: "실패" };

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;
function day(d: string | null) {
  if (!d) return "아직 안 함";
  const date = new Date(`${d}T00:00:00`);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  return m < 60 ? `${Math.max(1, m)}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
};

/** 관리자 패널: friends waiting, 신고(공부 팩 · AI 문제), AI health right now, each friend's week, every material's progress. */
export function AdminScreen({ waiting, activity, materials, reports: initial }: { waiting: number; activity: Activity[] | null; materials: MaterialRow[] | null; reports: Report[] }) {
  const router = useRouter();
  const [reports, setReports] = useState(initial);
  const [clearing, setClearing] = useState<string | null>(null);
  const [clearFailed, setClearFailed] = useState<string | null>(null);

  async function clear(r: Report) {
    setClearing(r.key);
    setClearFailed(null);
    try {
      const res = (await (await fetch("/api/admin/reports", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ table: r.table, id: r.id }) })).json()) as { ok: boolean; reason?: string };
      if (res.ok) setReports((list) => list.filter((x) => x.key !== r.key));
      else setClearFailed(res.reason === "sql" ? "Supabase에서 SQL 0029를 실행하면 처리(지우기)할 수 있어요." : "처리하지 못했어요. 다시 시도해 주세요.");
    } catch {
      setClearFailed("처리하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setClearing(null);
    }
  }
  const [health, setHealth] = useState<{ pool: PoolHealth[]; gemini: GeminiHealth[] } | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);

  async function check() {
    setChecking(true);
    setCheckFailed(false);
    try {
      const res = (await (await fetch("/api/admin/ai")).json()) as { ok: boolean; pool?: PoolHealth[]; gemini?: GeminiHealth[] };
      if (!res.ok) throw new Error();
      setHealth({ pool: res.pool ?? [], gemini: res.gemini ?? [] });
    } catch {
      setCheckFailed(true);
    } finally {
      setChecking(false);
    }
  }

  const needsSql = activity === null || materials === null;
  const stuck = (materials ?? []).filter((m) => m.status === "failed" || m.status === "uploading");

  return (
    <div className={base.screen}>
      <header className={base.header}>
        <button type="button" className={base.back} aria-label="뒤로" onClick={() => goBack(router)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1 className={base.title}>관리자</h1>
      </header>

      <div className={styles.summary}>
        <div>
          <b>{activity?.filter((a) => a.status === "approved").length ?? "—"}</b>
          <span>함께하는 친구</span>
        </div>
        <div>
          <b>{activity?.filter((a) => a.answers_7d > 0).length ?? "—"}</b>
          <span>이번 주 공부한 친구</span>
        </div>
        <div>
          <b>{materials?.reduce((n, m) => n + m.questions, 0) ?? "—"}</b>
          <span>만든 문제</span>
        </div>
      </div>

      <section className={base.group} aria-labelledby="a-people">
        <h2 id="a-people" className={base.groupTitle}>
          친구
        </h2>
        <div className={base.rows}>
          <PushLink href="/settings/people" className={base.rowButton}>
            <span>친구 승인·초대</span>
            <span className={base.value}>{waiting ? `${waiting}명 기다려요` : "초대하기"}</span>
          </PushLink>
        </div>
      </section>

      <section className={base.group} aria-labelledby="a-reports">
        <h2 id="a-reports" className={base.groupTitle}>
          신고 {reports.length > 0 && <span className={styles.warnCount}>{reports.length}개</span>}
        </h2>
        <p className={styles.lead}>친구들이 공부 화면에서 보낸 ‘범위 아니에요 · 빠졌어요 · 틀렸어요’와 ‘이 문제 이상해요’예요. 고친 뒤 처리함을 누르면 목록에서 빠져요.</p>
        {clearFailed && (
          <p className={base.error} role="alert">
            {clearFailed}
          </p>
        )}
        <ul className={styles.list}>
          {reports.length === 0 && <li className={styles.empty}>들어온 신고가 없어요</li>}
          {reports.map((r) => (
            <li key={r.key} className={styles.card}>
              <div className={styles.cardTop}>
                <span className={styles.chip} data-tone={r.kind.includes("틀") ? "bad" : "warn"}>
                  {r.kind}
                </span>
                {r.href ? (
                  <PushLink href={r.href} className={styles.link}>
                    {r.where}
                  </PushLink>
                ) : (
                  <b className={styles.name}>{r.where}</b>
                )}
              </div>
              {r.note && <p className={styles.note}>“{r.note}”</p>}
              <div className={styles.reportFoot}>
                <span className={styles.stats}>
                  {r.who} · {ago(r.at)} · {r.table === "pack_reports" ? "공부 팩" : "AI 문제"}
                </span>
                <button type="button" className={styles.clear} onClick={() => clear(r)} disabled={clearing === r.key}>
                  {clearing === r.key ? "처리 중…" : "처리함"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {needsSql && <p className={styles.sql}>친구 활동과 자료 현황은 Supabase에서 SQL 0016을 실행하면 보여요.</p>}

      <section className={base.group} aria-labelledby="a-ai">
        <h2 id="a-ai" className={base.groupTitle}>
          AI 상태
        </h2>
        <p className={styles.lead}>모든 AI에 짧은 질문을 하나씩 보내서 지금 답하는지 봐요. 제미나이는 앱 공용 키 기준이에요.</p>
        <Button variant="ghost" onClick={check} busy={checking}>
          {health ? "다시 점검하기" : "지금 점검하기"}
        </Button>
        {checkFailed && (
          <p className={base.error} role="alert">
            점검하지 못했어요. 다시 시도해 주세요.
          </p>
        )}
        {health && (
          <>
            <h3 className={styles.sub}>공용 무료 AI (대화·힌트·글자 있는 자료)</h3>
            <ul className={styles.list}>
              {health.pool.length === 0 && <li className={styles.empty}>설정된 공용 AI가 없어요</li>}
              {health.pool.map((h) => (
                <li key={h.id} className={styles.item}>
                  <span className={styles.name}>{h.label}</span>
                  <span className={styles.chip} data-tone={STATE[h.state].tone}>
                    {STATE[h.state].text}
                    {h.state === "ok" ? ` · ${seconds(h.ms)}` : h.note ? ` · ${h.note}` : ""}
                  </span>
                </li>
              ))}
            </ul>
            <h3 className={styles.sub}>제미나이 (스캔·사진·손글씨, 위에서부터 차례로)</h3>
            <ul className={styles.list}>
              {health.gemini.length === 0 && <li className={styles.empty}>앱 공용 제미나이 키가 없어요</li>}
              {health.gemini.map((h) => (
                <li key={h.model} className={styles.item}>
                  <span className={styles.name}>{h.model}</span>
                  <span className={styles.chip} data-tone={STATE[h.state].tone}>
                    {STATE[h.state].text}
                    {h.state === "ok" ? ` · ${seconds(h.ms)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {activity && (
        <section className={base.group} aria-labelledby="a-week">
          <h2 id="a-week" className={base.groupTitle}>
            친구 활동 (최근 7일)
          </h2>
          <ul className={styles.list}>
            {activity.length === 0 && <li className={styles.empty}>아직 아무도 없어요</li>}
            {activity.map((a) => (
              <li key={a.id} className={styles.card}>
                <div className={styles.cardTop}>
                  <b>{a.name}</b>
                  {a.status !== "approved" && <span className={styles.chip} data-tone="mute">{a.status === "pending" ? "승인 대기" : "멈춤"}</span>}
                  <span className={styles.chip} data-tone={a.has_key ? (a.key_shared ? "good" : "mute") : "warn"}>
                    {a.has_key ? (a.key_shared ? "🔑 키 공유 중" : "🔑 키 있음") : "키 없음"}
                  </span>
                </div>
                <p className={styles.stats}>
                  {a.answers_7d}문제 · {a.answers_7d ? `정답 ${Math.round((a.correct_7d / a.answers_7d) * 100)}%` : "정답률 —"} · {a.minutes_7d}분 · 자료 {a.materials}개 · 마지막 공부 {day(a.last_study)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {materials && (
        <section className={base.group} aria-labelledby="a-materials">
          <h2 id="a-materials" className={base.groupTitle}>
            자료 현황 {stuck.length > 0 && <span className={styles.warnCount}>{stuck.length}개 확인 필요</span>}
          </h2>
          <ul className={styles.list}>
            {materials.length === 0 && <li className={styles.empty}>아직 올린 자료가 없어요</li>}
            {materials.map((m) => (
              <li key={m.id} className={styles.card}>
                <div className={styles.cardTop}>
                  <PushLink href={`/materials/${m.id}`} className={styles.link}>
                    {m.title}
                  </PushLink>
                  <span className={styles.chip} data-tone={m.status === "done" ? "good" : m.status === "failed" || m.status === "uploading" ? "bad" : "warn"}>
                    {MATERIAL_STATE[m.status] ?? m.status}
                    {m.status === "reading" && m.total ? ` ${m.progress}/${m.total}` : ""}
                  </span>
                </div>
                <p className={styles.stats}>
                  {m.owner_name} · {KIND_META[m.kind as MaterialKind]?.label ?? m.kind} · 개념 {m.concepts}개 · 문제 {m.questions}개
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

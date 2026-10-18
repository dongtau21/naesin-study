"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, buttonClassName } from "@/components/Button";
import { PushLink } from "@/components/PushLink";
import { SetupFrame } from "@/components/SetupFrame";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { CLASS_QUESTION, KIND_META, shrinkImage, storagePath, type MaterialKind } from "@/lib/materials";
import { nextChunk, PDF_CHUNK, PHOTO_CHUNK } from "@/lib/reading";
import { aiMessage } from "@/lib/setupClient";
import { createBrowserSupabase } from "@/lib/supabase/client";
import styles from "./read.module.css";

type Material = {
  id: string;
  owner_id: string;
  kind: MaterialKind;
  title: string;
  mime: string;
  file_count: number;
  status: string;
  progress: number;
  total: number;
  range_from?: number | null;
  range_to?: number | null;
  mine: boolean;
};
/** What the reading loop is doing right now (shown live, like a "thinking…" line). */
type Live = { since: number; avgMs: number | null; retry: number; busy: boolean };
type Concept = { name: string; summary: string; evidence: string };
type Issue = { item: number; reason: string };
type Trend = { questions: number; essay: number; fromTextbook: number; concepts: Record<string, number> } | null;
type Detail = { material: Material; concepts: Concept[]; issues: Issue[]; trend: Trend };

const MESSAGES: Record<string, string> = {
  nokey: "AI 열쇠부터 연결해 주세요.",
  storage: "파일을 불러오지 못했어요. 다시 시도해 주세요.",
  notfound: "자료를 찾지 못했어요.",
  pdf: "PDF를 열지 못했어요. 암호가 걸려 있으면 풀고 다시 올려 주세요.",
  range: "시험 범위 쪽이 PDF에 없어요. 쪽 번호를 확인하고 다시 올려 주세요.",
};

async function call<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    return (await (await fetch(url, init)).json()) as T;
  } catch {
    return null;
  }
}

/** `preview` renders a fixed state without calling the server (screen gallery only). */
export function ReadScreen({ id, preview }: { id: string; preview?: Detail }) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(preview ?? null);
  const [failed, setFailed] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const [live, setLive] = useState<Live>({ since: 0, avgMs: null, retry: 0, busy: false });
  const alive = useRef(true);

  const load = useCallback(async () => {
    const res = await call<{ ok: boolean } & Detail>(`/api/materials/${id}`);
    if (!res?.ok) {
      setFailed(MESSAGES.notfound);
      return null;
    }
    setDetail(res);
    return res;
  }, [id]);

  // Read chunk after chunk while this screen is open; resume where it stopped.
  useEffect(() => {
    if (preview) return;
    alive.current = true;
    (async () => {
      setFailed(null);
      let d = detail ?? (await load());
      if (!d) return;
      // A friend's shared material still being read: just refresh now and then.
      if (!d.material.mine) {
        while (alive.current && (d.material.status === "ready" || d.material.status === "reading")) {
          await new Promise((res) => setTimeout(res, 10_000));
          if (!alive.current) return;
          d = (await load()) ?? d;
        }
        return;
      }
      const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
      const times: number[] = [];
      let retry = 0;
      while (alive.current && (d.material.status === "ready" || d.material.status === "reading")) {
        const since = Date.now();
        setLive((l) => ({ ...l, since }));
        const r = await call<{ ok: boolean; reason?: string; status?: string; progress?: number; total?: number; busy?: boolean }>(
          `/api/materials/${id}/read`,
          { method: "POST" },
        );
        if (!alive.current) return;
        if (!r?.ok) {
          // A slow or dropped AI answer is common: try the same pages again twice before bothering the user
          if ((!r || !r.reason || r.reason === "failed") && retry < 2) {
            retry += 1;
            setLive((l) => ({ ...l, retry }));
            await wait(4000);
            continue;
          }
          setFailed(MESSAGES[r?.reason ?? ""] ?? aiMessage(r?.reason));
          return;
        }
        retry = 0;
        const moved = (r.progress ?? 0) !== d.material.progress;
        if (moved && d.material.total > 0) times.push(Date.now() - since);
        const avgMs = times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
        setLive((l) => ({ ...l, retry: 0, busy: !!r.busy, avgMs: avgMs ?? l.avgMs }));
        if (r.busy) await wait(3000);
        d = { ...d, material: { ...d.material, status: r.status ?? "reading", progress: r.progress ?? 0, total: r.total ?? 0 } };
        setDetail(d);
        if (r.status === "done") {
          await load();
          return;
        }
        // show the concepts found so far
        if (moved) {
          const fresh = await call<{ ok: boolean } & Detail>(`/api/materials/${id}`);
          if (!alive.current) return;
          if (fresh?.ok) setDetail((cur) => (cur ? { ...fresh, material: { ...fresh.material, ...cur.material } } : fresh));
        }
      }
    })();
    return () => {
      alive.current = false;
    };
    // `detail` is read once at the start of each run; reruns come from `run`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, run, load, preview]);

  if (!detail && failed) return <ErrorState title="자료를 불러오지 못했어요" onRetry={() => setRun((n) => n + 1)} />;
  if (!detail) return <LoadingState />;

  const { material: m, concepts, issues, trend } = detail;
  const reading = m.status === "ready" || m.status === "reading";

  if (m.status === "uploading") {
    return (
      <div className={styles.screen}>
        <h1 className={styles.title}>올리다 멈춘 자료예요</h1>
        <p className={styles.note}>{m.title} · 지우고 다시 올려 주세요.</p>
        {m.mine && <DeleteMaterial id={m.id} onDeleted={() => (router.refresh(), router.replace("/materials"))} />}
      </div>
    );
  }

  if (reading && !m.mine) {
    return (
      <div className={styles.screen}>
        <h1 className={styles.title}>친구가 올린 자료를 읽는 중이에요</h1>
        <p className={styles.note}>
          {m.title}
          {m.total > 0 ? ` · ${m.progress}/${m.total}` : ""} · 다 읽으면 여기서 볼 수 있어요.
        </p>
      </div>
    );
  }
  const unit = m.mime === "application/pdf" ? "쪽" : "장";
  const percent = m.total > 0 ? Math.round((m.progress / m.total) * 100) : 0;

  if (reading) {
    return (
      <SetupFrame
        progress={percent}
        title={
          <>
            AI가 읽는 중이에요
            <br />
            <span className={styles.count}>{m.total > 0 ? `${m.progress}/${m.total}${unit}` : "준비 중"}</span>
          </>
        }
        action={failed ? { label: "다시 시도", onClick: () => setRun((n) => n + 1) } : { label: "읽는 중이에요", onClick: () => {}, busy: true }}
      >
        <p className={styles.lead}>{m.title}</p>
        {!failed && <ReadingLive m={m} concepts={concepts} live={live} />}
        <p className={styles.note}>이 화면을 열어두면 계속 읽어요. 나갔다 와도 이어서 해요.</p>
        {failed && (
          <p className={styles.error} role="alert">
            {failed}
          </p>
        )}
      </SetupFrame>
    );
  }

  return (
    <div className={styles.screen}>
      <Results detail={detail} onChanged={() => void load()} />
      {m.mine && m.kind === "notes" && <ClassNote materialId={m.id} />}
      {m.mine && (
        <PushLink href="/materials/new" className={`${buttonClassName("ghost")} ${styles.another}`}>
          하나 더 올리기
        </PushLink>
      )}
      {m.mine ? <DeleteMaterial id={m.id} onDeleted={() => (router.refresh(), router.replace("/materials"))} /> : <p className={styles.note}>친구가 올린 자료예요</p>}
      {failed && (
        <p className={styles.error} role="alert">
          {failed}
        </p>
      )}
      {/* concepts and trend are rendered by Results */}
      {concepts.length === 0 && !trend && issues.length === 0 && <p className={styles.note}>찾은 개념이 없어요.</p>}
    </div>
  );
}

const PHASES = ["쪽을 펼쳐보는 중", "핵심 개념 찾는 중", "시험에 나올 만한 곳 표시하는 중", "문제 만들 거리 고르는 중", "정리해서 저장하는 중"];

/** The live log while reading: what's done, what's being read right now (with seconds), what's next. */
function ReadingLive({ m, concepts, live }: { m: Material; concepts: Concept[]; live: Live }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const secs = live.since && now > live.since ? Math.round((now - live.since) / 1000) : 0;
  const pdf = m.mime === "application/pdf";
  const span = (a: number, b: number) => (pdf ? `${a}~${b}쪽` : `사진 ${a}~${b}장`);
  const state = { mime: m.mime, progress: m.progress, total: m.total, range_from: m.range_from ?? null, range_to: m.range_to ?? null };
  const current = m.total > 0 ? nextChunk(state) : null;
  const after = current ? nextChunk({ ...state, progress: m.progress + (current.to - current.from + 1) }) : null;
  const first = pdf ? (m.range_from ?? 1) : 1;
  const size = pdf ? PDF_CHUNK : PHOTO_CHUNK;
  const chunksLeft = Math.ceil(Math.max(0, m.total - m.progress) / size);
  const perChunk = live.avgMs ?? (pdf ? 40_000 : 25_000);
  const etaMin = Math.max(1, Math.round((chunksLeft * perChunk - secs * 1000) / 60_000));
  const phase = PHASES[Math.min(PHASES.length - 1, Math.floor(secs / 8))];

  let doing: string;
  let detail: string;
  if (live.retry > 0) {
    doing = `AI가 잠깐 버벅여서 다시 부르는 중 (${live.retry}/2)`;
    detail = "같은 쪽부터 다시 읽어요. 읽은 건 그대로 있어요.";
  } else if (live.busy) {
    doing = "아까 시작한 읽기를 마무리하는 중";
    detail = "나갔다 오기 전에 보낸 부분이에요. 끝나면 바로 이어서 해요.";
  } else if (!current) {
    doing = pdf ? "PDF를 10쪽씩 나누는 중" : "사진 정리하는 중";
    detail = "큰 파일은 이 단계가 조금 걸려요.";
  } else {
    doing = `${span(current.from, current.to)} 읽는 중`;
    detail = secs > 75 ? "이번 쪽이 좀 빽빽하네요. 그래도 잘 읽고 있어요." : phase;
  }

  return (
    <div className={styles.live} aria-live="polite">
      {m.progress > 0 && (
        <p className={styles.step}>
          <span className={styles.done} aria-hidden>✓</span>
          {span(first, first + m.progress - 1)} 다 읽었어요{concepts.length ? ` · 개념 ${concepts.length}개` : ""}
        </p>
      )}
      <div className={styles.step}>
        <span className={styles.spin} aria-hidden />
        <div>
          <b>
            {doing}
            <span className={styles.dots} aria-hidden />
          </b>
          <span className={styles.sec}>{secs > 0 ? ` ${secs}초` : ""}</span>
          <p className={styles.phase}>{detail}</p>
        </div>
      </div>
      {after && (
        <p className={`${styles.step} ${styles.next}`}>
          <span className={styles.wait} aria-hidden>○</span>
          다음 {span(after.from, after.to)}
        </p>
      )}
      {m.total > 0 && <p className={styles.eta}>{live.avgMs ? `남은 시간 약 ${etaMin}분` : `${pdf ? "10쪽" : "사진 4장"}에 30초~1분쯤 걸려요`}</p>}
      {concepts.length > 0 && (
        <ul className={styles.chips}>
          {concepts.slice(-8).reverse().map((c, i) => (
            <li key={`${c.name}-${i}`}>{c.name}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Results({ detail, onChanged }: { detail: Detail; onChanged: () => void }) {
  const { material: m, concepts, issues, trend } = detail;
  const [all, setAll] = useState(false);
  const shown = all ? concepts : concepts.slice(0, 30);
  return (
    <>
      <p className={styles.kind}>{KIND_META[m.kind].label}</p>
      <h1 className={styles.title}>{m.title}</h1>
      <p className={styles.found}>개념 {concepts.length}개를 찾았어요</p>

      {trend && trend.questions > 0 && (
        <div className={styles.trend}>
          <div>
            <b>{trend.questions}문제</b>
            <span>분석한 문제</span>
          </div>
          <div>
            <b>서술형 {Math.round((trend.essay / trend.questions) * 100)}%</b>
            <span>배점이 커요</span>
          </div>
          <div>
            <b>본문에서 {Math.round((trend.fromTextbook / trend.questions) * 100)}%</b>
            <span>교과서 본문 그대로</span>
          </div>
          <div>
            <b>
              {Object.entries(trend.concepts)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3)
                .map(([c]) => c)
                .join(" · ") || "—"}
            </b>
            <span>많이 나온 개념</span>
          </div>
        </div>
      )}

      {m.mine && issues.length > 0 && (
        <ul className={styles.issues}>
          {issues.map((i) => (
            <Retake key={i.item} material={m} item={i.item} onDone={onChanged} />
          ))}
        </ul>
      )}

      <ul className={styles.concepts}>
        {shown.map((c, i) => (
          <li key={`${i}-${c.name}`}>
            <b>{c.name}</b>
            <span>{c.evidence}</span>
            {c.summary && <p>{c.summary}</p>}
          </li>
        ))}
      </ul>
      {!all && concepts.length > 30 && (
        <Button variant="flat" onClick={() => setAll(true)}>
          {concepts.length - 30}개 더 보기
        </Button>
      )}
    </>
  );
}

function Retake({ material: m, item, onDone }: { material: Material; item: number; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPdf = m.mime === "application/pdf";

  async function retake(file: File | undefined) {
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await shrinkImage(file);
      const { error: up } = await createBrowserSupabase()
        .storage.from("materials")
        .upload(storagePath(m.owner_id, m.id, item, "jpg"), blob, { contentType: "image/jpeg", upsert: true });
      if (up) throw new Error("upload");
      const r = await call<{ ok: boolean; reason?: string }>(`/api/materials/${m.id}/retake`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ item }),
      });
      if (!r?.ok) setError(aiMessage(r?.reason));
      onDone();
    } catch {
      setError("다시 올리지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={styles.issue}>
      <p>{isPdf ? `${item}쪽을 읽지 못했어요.` : `${item}번째 사진이 흐려요. 그 장만 다시 찍어 주세요.`}</p>
      {!isPdf && (
        <label className={styles.retake} aria-busy={busy || undefined}>
          {busy ? "올리는 중…" : "다시 찍기"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            aria-label={`${item}번째 사진 다시 찍기`}
            onChange={(e) => void retake(e.target.files?.[0])}
            disabled={busy}
          />
        </label>
      )}
      {error && <p className={styles.errorSmall}>{error}</p>}
    </li>
  );
}

function ClassNote({ materialId }: { materialId: string }) {
  const [answer, setAnswer] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "saved" | "failed">("idle");

  async function save() {
    if (!answer.trim() || state === "busy") return;
    setState("busy");
    const r = await call<{ ok: boolean }>("/api/class-notes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answer: answer.trim(), materialId }),
    });
    setState(r?.ok ? "saved" : "failed");
  }

  if (state === "saved") return <p className={styles.saved}>저장했어요. 오늘 길에 반영할게요.</p>;
  return (
    <div className={styles.ask}>
      <label htmlFor="class-note">{CLASS_QUESTION}</label>
      <textarea id="class-note" value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={1000} placeholder="예: 광합성 명반응이 헷갈려요" />
      {state === "failed" && <p className={styles.errorSmall}>저장하지 못했어요. 다시 시도해 주세요.</p>}
      <Button variant="primary" onClick={save} disabled={!answer.trim()} busy={state === "busy"}>
        저장하기
      </Button>
    </div>
  );
}

function DeleteMaterial({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function remove() {
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    const r = await call<{ ok: boolean }>(`/api/materials/${id}`, { method: "DELETE" });
    if (r?.ok) onDeleted();
    else {
      setBusy(false);
      setError(true);
    }
  }

  return (
    <div className={styles.delete}>
      <Button variant="flat" onClick={remove} busy={busy}>
        {confirm ? "정말 지울까요? 한 번 더 누르면 지워요" : "이 자료 지우기"}
      </Button>
      {error && <p className={styles.errorSmall}>지우지 못했어요. 다시 시도해 주세요.</p>}
    </div>
  );
}

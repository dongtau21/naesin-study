"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Mascot, useBuddyLine } from "@/components/Mascot";
import { PushLink } from "@/components/PushLink";
import { checkFiles, KIND_META, type MaterialKind } from "@/lib/materials";
import type { ChangeKind } from "@/lib/server/changes";
import type { ChatMessage } from "@/lib/server/teacher";
import { SUBJECTS, type SubjectId } from "@/lib/setup";
import { guessKind, guessSubject, kindsFor, materialTitle } from "@/lib/teacherIntent";
import { uploadMaterial } from "@/lib/uploadClient";
import { useKeyboardInset } from "@/lib/keyboard";
import { streamTurn } from "@/lib/streamTurn";
import styles from "./teacher.module.css";

type Link = { label: string; href?: string; kind?: ChangeKind; id?: number };
type PackLite = { id: string; title: string; subject: string };
type Change = { id: number; kind: ChangeKind; label: string; href: string | null; undoable: boolean; undone: boolean };
type Stage = "checks" | "practice2" | "practice3" | "deep";

/** 바꾼 것 카드의 표시 (시안 A): + 넣음 · ↺ 다시 하기 · ✓ 끝냄 · − 뺌 · = 분량 */
const KIND: Record<ChangeKind, { mark: string; tone: string }> = {
  add: { mark: "+", tone: "green" },
  note: { mark: "+", tone: "green" },
  show: { mark: "+", tone: "green" },
  redo: { mark: "↺", tone: "orange" },
  done: { mark: "✓", tone: "blue" },
  hide: { mark: "−", tone: "red" },
  plan: { mark: "=", tone: "blue" },
};
const QUICK = [
  { label: "오늘 뭐부터?", text: "오늘 뭐부터 하면 돼?" },
  { label: "어려운 문제 많이", text: "오늘은 어려운 문제 많이 풀고 싶어" },
  { label: "벼락치기", text: "벼락치기 돌다리 만들어 줘: " },
  { label: "분량 바꾸기", text: "하루 분량 바꿔 줘: " },
];
const STAGE_CHIPS: { id: Stage; label: string }[] = [
  { id: "checks", label: "이해 확인" },
  { id: "practice2", label: "실전 2" },
  { id: "practice3", label: "실전 3" },
  { id: "deep", label: "심화" },
];
const STAGE_NAME: Record<Stage, string> = { checks: "이해 확인", practice2: "실전 2단계", practice3: "실전 3단계", deep: "심화" };

/** 사진 한 장을 AI가 보기 좋게 줄여서 (긴 변 1024px JPEG) */
async function thumb(f: File): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.75);
  } catch {
    return null;
  }
}
type Shown = ChatMessage & { links?: Link[]; failed?: string; retry?: { text: string; materialId: string | null } };

const SUGGESTIONS = ["오늘 뭐부터 하면 돼?", "오늘은 어려운 문제 많이 풀고 싶어", "이거 내일까지 토씨 하나 안 틀리고 외워야 해", "한국사 못 고친 오답만 모아 줘", "이 사진 2-4에 넣어 줘"];

const JOB_FAILED: Record<string, string> = {
  quota: "오늘 AI 한도가 찼어. 내일 다시 해 줄게.",
  empty: "자료에서 외울 내용을 못 찾았어. 사진을 더 밝게 찍어 줄래?",
  setup: "관리자가 SQL 0023을 실행해야 만들 수 있어.",
  invalid: "요청이 이상해서 못 했어. 다시 말해 줄래?",
};

const FAILED: Record<string, string> = {
  nokey: "AI 키가 아직 없어요. 설정에서 무료 키를 넣으면 대화할 수 있어요.",
  quota: "오늘 AI 한도가 찼어요. 내일 다시 이야기해요.",
  invalid: "AI 키가 맞지 않아요. 설정에서 키를 다시 넣어 주세요.",
  failed: "AI가 대답하지 않았어요. 다시 보내 볼까요?",
  saved: "대화를 저장하지 못했어요. 다시 보내 볼까요?",
};

let localId = -1;

type Json = Record<string, unknown> & { ok?: boolean; reason?: string };
async function call(url: string, body?: unknown, method?: string): Promise<Json | null> {
  try {
    const r = await fetch(url, { method: method ?? (body === undefined ? "GET" : "POST"), headers: body === undefined ? undefined : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    return (await r.json()) as Json;
  } catch {
    return null;
  }
}
type Turn = { ok: boolean; reason?: string; reply?: ChatMessage; done?: Link[]; jobs?: Record<string, unknown>[] };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * AI 선생님, like Notion AI but your buddy: talk, give PDFs/photos ("과학에 이 문제집 추가해줘"),
 * and "쌤이 이거 나온대" marks concepts so they come earlier and harder in the plan.
 */
export function TeacherChat({ history, subjects, hasKey, ask, packs = [], todayChanges }: { history: (ChatMessage & { links?: Link[] })[]; subjects: SubjectId[]; hasKey: boolean; ask?: string; packs?: PackLite[]; todayChanges?: Change[] | null }) {
  const [messages, setMessages] = useState<Shown[]>(history);
  const [text, setText] = useState(ask ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [kind, setKind] = useState<MaterialKind | null>(null);
  const [subject, setSubject] = useState<SubjectId | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /** 지금 오고 있는 답 (스트리밍) */
  const [live, setLive] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [changes, setChanges] = useState<Change[] | null>(todayChanges ?? null);
  const [allOpen, setAllOpen] = useState(false);
  const [undone, setUndone] = useState<Set<number>>(new Set());
  const [undoing, setUndoing] = useState<number | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [guess, setGuess] = useState<{ packId: string; title: string; what: string } | "looking" | null>(null);
  const [stage, setStage] = useState<Stage>("checks");
  const [choosing, setChoosing] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const hello = useBuddyLine("hello");
  useKeyboardInset();

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: messages.length > history.length ? "smooth" : "instant" });
  }, [messages.length, busy, history.length, live]);

  // 오늘 AI가 바꾼 것 (SQL 0025 전이면 null → 띠·되돌리기 숨김)
  useEffect(() => {
    if (todayChanges !== undefined) return;
    let live = true;
    call("/api/teacher/changes").then((r) => live && r?.ok && setChanges((r.changes as Change[] | null) ?? null));
    return () => {
      live = false;
    };
  }, [todayChanges]);
  const refreshChanges = () => call("/api/teacher/changes").then((r) => alive.current && r?.ok && setChanges((r.changes as Change[] | null) ?? null));

  async function undo(id: number) {
    if (undoing) return;
    setUndoing(id);
    const r = await call("/api/teacher/undo", { id });
    setUndoing(null);
    if (r?.ok || r?.reason === "gone") {
      setUndone((u) => new Set(u).add(id));
      setChanges((c) => c?.map((x) => (x.id === id ? { ...x, undone: true } : x)) ?? c);
    }
  }

  const isPdf = files.some((f) => f.type === "application/pdf");
  const photosOnly = files.length > 0 && !isPdf;
  const shownKind = kind ?? (files.length ? guessKind(text, isPdf) : null);
  const shownSubject = subject ?? guessSubject(text, subjects);
  const check = files.length && shownKind ? checkFiles(shownKind, files) : null;
  const ready = !busy && (photosOnly || ((text.trim().length > 0 || files.length > 0) && (!files.length || (check?.ok && (!KIND_META[shownKind!].needsSubject || shownSubject)))));

  function pick(list: File[]) {
    setFiles(list);
    setKind(null);
    setSubject(null);
    setPreviews([]);
    setGuess(null);
    setChoosing(false);
    setStage("checks");
    const imgs = list.filter((f) => f.type.startsWith("image/"));
    if (!imgs.length || imgs.length !== list.length) return;
    // 사진이면: 미리보기 + AI가 어느 단원인지 한 번 봄 (실패하면 그 줄만 없음)
    void Promise.all(imgs.slice(0, 3).map(thumb)).then((t) => alive.current && setPreviews(t.filter((x): x is string => !!x)));
    setGuess("looking");
    void thumb(imgs[0]).then(async (img) => {
      const r = img ? await call("/api/teacher/classify", { image: img.split(",")[1] }) : null;
      if (alive.current) setGuess(r?.ok ? { packId: String(r.packId), title: String(r.title), what: String(r.what ?? "") } : null);
    });
  }

  /** 사진 패널의 버튼: 올리고 → 단원에 넣기(job) 또는 AI에게 그대로 부탁 */
  async function photoAction(how: "note" | "solve" | "cram" | "send", packId?: string) {
    if (busy || !files.length) return;
    const pack = packs.find((p) => p.id === packId);
    const said = text.trim();
    const line =
      how === "note" && pack
        ? `사진 ${files.length}장 → ${pack.title} · ${STAGE_NAME[stage]}에 넣어 줘${said ? ` (${said})` : ""}`
        : how === "solve"
          ? said || "이 문제 풀어 줘"
          : how === "cram"
            ? `이거 벼락치기로 외우게 해 줘${said ? `: ${said}` : ""}`
            : said || "이 사진 봐 줘";
    const subjectOf = (pack?.subject as SubjectId | undefined) ?? shownSubject ?? subjects[0];
    const sending = files;
    setMessages((m) => [...m, { id: localId--, role: "me", body: line, material_id: null, created_at: "" }]);
    setText("");
    pick([]);
    setBusy("자료 올리는 중…");
    const res = await uploadMaterial({ kind: "workbook", subject: subjectOf, title: materialTitle(subjectOf, "workbook"), files: sending, onProgress: (p) => setBusy(`자료 올리는 중… ${p}%`) });
    if (!res.ok) {
      setBusy(null);
      setMessages((m) => [...m, { id: localId--, role: "buddy", body: res.message, material_id: null, created_at: "", failed: "upload" }]);
      return;
    }
    if (how === "note" && pack) {
      await runJob({ kind: "note", packId: pack.id, stage, text: "", ask: said || "사진 속 문제를 원문 그대로 옮기고 보기마다 해설을 길게", materialId: res.id });
      setBusy(null);
      return;
    }
    setBusy(null);
    await send({ text: line, materialId: res.id }, true);
  }

  async function send(retry?: { text: string; materialId: string | null }, shown = false) {
    if (busy) return;
    const body = retry?.text ?? text.trim();
    let materialId = retry?.materialId ?? null;
    if (!retry) {
      setMessages((m) => [...m, { id: localId--, role: "me", body: body || `${files.length > 1 ? `파일 ${files.length}개` : files[0]?.name}를 보냈어요`, material_id: null, created_at: "" }]);
      setText("");
    } else {
      if (!shown) setMessages((m) => m.filter((x) => x.retry !== retry));
    }

    if (!retry && files.length) {
      setBusy("자료 올리는 중…");
      const res = await uploadMaterial({ kind: shownKind!, subject: shownSubject, title: materialTitle(shownSubject, shownKind!), files, onProgress: (p) => setBusy(`자료 올리는 중… ${p}%`), onStage: (s) => s === "cutting" && setBusy("PDF 자르는 중…") });
      pick([]);
      if (!res.ok) {
        setBusy(null);
        setMessages((m) => [...m, { id: localId--, role: "buddy", body: res.message, material_id: null, created_at: "", failed: "upload" }]);
        return;
      }
      materialId = res.id;
    }

    setBusy("생각하는 중…");
    try {
      const res = (await streamTurn<Turn>("/api/teacher", { text: body, materialId }, (v) => alive.current && setLive(v || null))) as Turn;
      if (!res.ok || !res.reply) throw Object.assign(new Error("ai"), { reason: res.reason ?? "failed" });
      setLive(null);
      setMessages((m) => [...m, { ...res.reply!, links: res.done }]);
      // 노션 AI처럼: 오래 걸리는 일(벼락치기 만들기, 자료를 단원에 넣기)은 이어서 바로 한다
      for (const job of res.jobs ?? []) if (alive.current) await runJob(job);
      if (res.done?.some((d) => d.id)) void refreshChanges();
    } catch (e) {
      const reason = (e as { reason?: string }).reason ?? "failed";
      setMessages((m) => [
        ...m,
        { id: localId--, role: "buddy", body: FAILED[reason] ?? FAILED.failed, material_id: null, created_at: "", failed: reason, retry: reason === "nokey" || reason === "invalid" ? undefined : { text: body, materialId } },
      ]);
    } finally {
      setLive(null);
      setBusy(null);
    }
  }

  /** A long job the assistant decided on, with a progress line while it works. */
  async function runJob(job: Record<string, unknown>) {
    const note = (body: string, extra: Partial<Shown> = {}) =>
      setMessages((m) => [...m, { id: localId--, role: "buddy", body, material_id: null, created_at: "", ...extra }]);
    setBusy(job.kind === "cram" ? "⚡ 벼락치기 돌다리 만드는 중… (1~2분)" : job.kind === "univ" ? "🔎 최근 입시 결과 찾는 중… (20초쯤)" : "📎 자료를 단원에 넣는 중… (사진 한 장에 20초쯤)");
    for (let attempt = 0; attempt < 3 && alive.current; attempt++) {
      const r = await call("/api/teacher/job", job);
      if (r?.ok) {
        // 대학 찾기처럼 글로 끝나는 일은 그 글을 그대로
        if (typeof r.text === "string") return note(r.text);
        if (typeof r.id === "number") void refreshChanges();
        return note("다 했어! 눌러서 바로 시작해.", { links: [{ label: String(r.label), href: String(r.href), kind: r.kind as ChangeKind | undefined, id: typeof r.id === "number" ? r.id : undefined }] });
      }
      if (r?.reason === "rate") {
        setBusy("AI가 1분 한도에 걸려서 30초 쉬었다 다시 할게…");
        await wait(30_000);
        continue;
      }
      if (r?.reason === "failed" && attempt < 2) continue;
      return note(JOB_FAILED[String(r?.reason)] ?? "만들다가 멈췄어. 다시 말해 줄래?", { failed: "job" });
    }
  }

  return (
    <section className={styles.chat} aria-label="AI 어시스턴트">
      <header className={styles.head}>
        <Mascot mood="happy" size={44} />
        <div>
          <h1>AI 어시스턴트</h1>
          <p>말하면 내 돌다리를 바로 바꿔요</p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            className={styles.clear}
            disabled={!!busy}
            onClick={async () => {
              // first tap asks, second tap clears (what it changed in the 돌다리 stays)
              if (!clearing) return setClearing(true);
              setClearing(false);
              const r = await call("/api/teacher", undefined, "DELETE");
              if (r?.ok) setMessages([]);
            }}
            onBlur={() => setClearing(false)}
          >
            {clearing ? "지울까요?" : "새 대화"}
          </button>
        )}
      </header>
      {!!changes?.length && (
        <button type="button" className={styles.today} onClick={() => setAllOpen(true)} aria-haspopup="dialog">
          <span>오늘 AI가 바꾼 것 {changes.length}개</span>
          <em>모두 보기</em>
        </button>
      )}

      <ol className={styles.list}>
        <li className={styles.buddy}>
          <Mascot mood="happy" size={36} />
          <p>
            {hello} 말만 하면 내 돌다리를 바로 바꿔 줄게! 사진·파일도 그냥 던져 줘.
          </p>
        </li>
        {!hasKey && (
          <li className={styles.notice}>
            AI 키가 있어야 대화할 수 있어요. <PushLink href="/setup/key">키 넣기</PushLink>
          </li>
        )}
        {messages.map((m) =>
          m.role === "me" ? (
            <li key={m.id} className={styles.me}>
              <p>{m.body}</p>
            </li>
          ) : (
            <li key={m.id} className={styles.buddy} data-failed={m.failed || undefined}>
              <Mascot mood={m.failed ? "sad" : m.links?.length ? "cheer" : "happy"} size={36} />
              <div>
                <p>{m.body}</p>
                {!!m.links?.length && (
                  <div className={styles.links}>
                    {m.links.map((l) => (
                      <ChangeCard key={l.label} link={l} undone={!!l.id && undone.has(l.id)} canUndo={!!l.id && changes !== null} busy={undoing === l.id} onUndo={() => l.id && undo(l.id)} />
                    ))}
                  </div>
                )}
                {m.retry && (
                  <button type="button" className={styles.chip} onClick={() => send(m.retry)}>
                    다시 보내기
                  </button>
                )}
                {m.failed === "nokey" && (
                  <PushLink href="/setup/key" className={styles.chip}>
                    키 넣으러 가기
                  </PushLink>
                )}
              </div>
            </li>
          ),
        )}
        {live ? (
          <li className={styles.buddy} aria-live="polite">
            <Mascot mood="happy" size={36} />
            <div>
              <p>
                {live}
                <i className={styles.caret} aria-hidden="true" />
              </p>
            </div>
          </li>
        ) : (
          busy && (
            <li className={styles.buddy} aria-live="polite">
              <Mascot mood="think" size={36} />
              <p className={styles.typing}>{busy}</p>
            </li>
          )
        )}
        <div ref={endRef} />
      </ol>

      {messages.length === 0 && !busy && (
        <div className={styles.suggest}>
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" onClick={() => setText(s)}>
              {s}
            </button>
          ))}
        </div>
      )}

      <div className={styles.composer}>
        {messages.length > 0 && !files.length && !busy && (
          <div className={styles.quick} role="group" aria-label="자주 하는 부탁">
            {QUICK.map((q) => (
              <button key={q.label} type="button" onClick={() => setText(q.text)}>
                {q.label}
              </button>
            ))}
          </div>
        )}
        {photosOnly && (
          <div className={styles.photo}>
            <div className={styles.photoHead}>
              <div className={styles.thumbs} aria-hidden="true">
                {previews.slice(0, 2).map((p) => (
                  <img key={p.slice(-40)} src={p} alt="" />
                ))}
              </div>
              <div className={styles.photoText}>
                <b>사진 {files.length}장</b>
                {guess === "looking" && <span>AI가 어느 단원인지 보는 중…</span>}
                {guess && guess !== "looking" && (
                  <span>
                    AI가 보기엔: {guess.title}
                    {guess.what ? ` · ${guess.what}` : ""} 같아요
                  </span>
                )}
              </div>
              <button type="button" className={styles.photoX} aria-label="사진 빼기" onClick={() => pick([])}>
                ✕
              </button>
            </div>
            {choosing ? (
              <>
                <b className={styles.photoAsk}>어느 단원에 넣을까요?</b>
                <div className={styles.unitList}>
                  {packs.map((p) => (
                    <button key={p.id} type="button" onClick={() => photoAction("note", p.id)} style={{ "--c": SUBJECTS.find((x) => x.id === p.subject)?.color } as CSSProperties}>
                      <i aria-hidden="true" />
                      {p.title}
                    </button>
                  ))}
                </div>
                <button type="button" className={styles.unitBack} onClick={() => setChoosing(false)}>
                  ← 돌아가기
                </button>
              </>
            ) : (
              <>
                <b className={styles.photoAsk}>이 사진으로 뭐 할까요?</b>
                <div className={styles.photoGrid}>
                  {guess && guess !== "looking" ? (
                    <button type="button" data-main onClick={() => photoAction("note", guess.packId)}>
                      <b>{guess.title.split(" ")[0]} 단원에 넣기</b>
                      <small>추천 · 문제 원문 그대로 + 해설</small>
                    </button>
                  ) : (
                    <button type="button" data-main onClick={() => setChoosing(true)}>
                      <b>단원 골라서 넣기</b>
                      <small>문제 원문 그대로 + 해설</small>
                    </button>
                  )}
                  <button type="button" onClick={() => photoAction("solve")}>
                    <b>이 문제 풀어 줘</b>
                    <small>보기마다 왜 맞고 틀린지</small>
                  </button>
                  <button type="button" onClick={() => photoAction("cram")}>
                    <b>벼락치기로 외우기</b>
                    <small>언제까지 · 토씨까지?</small>
                  </button>
                  {guess && guess !== "looking" ? (
                    <button type="button" onClick={() => setChoosing(true)}>
                      <b>다른 단원에 넣기</b>
                      <small>단원 고르기</small>
                    </button>
                  ) : (
                    <button type="button" onClick={() => photoAction("send")}>
                      <b>그냥 보내기</b>
                      <small>AI가 보고 알아서</small>
                    </button>
                  )}
                </div>
              </>
            )}
            <div className={styles.stages} role="radiogroup" aria-label="문제가 들어갈 곳">
              <span>문제가 들어갈 곳:</span>
              {STAGE_CHIPS.map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={stage === c.id} onClick={() => setStage(c.id)}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {files.length > 0 && !photosOnly && (
          <div className={styles.attach}>
            <p>
              📎 {files.length > 1 ? `사진 ${files.length}장` : files[0].name}
              <button type="button" aria-label="첨부 빼기" onClick={() => pick([])}>
                ✕
              </button>
            </p>
            <div className={styles.options} role="group" aria-label="과목">
              {subjects.map((id) => {
                const s = SUBJECTS.find((x) => x.id === id)!;
                return (
                  <button key={id} type="button" aria-pressed={shownSubject === id} style={{ "--c": s.color } as CSSProperties} onClick={() => setSubject(id)}>
                    {s.name}
                  </button>
                );
              })}
            </div>
            <div className={styles.options} role="group" aria-label="자료 종류">
              {kindsFor(isPdf).map((k) => (
                <button key={k} type="button" aria-pressed={shownKind === k} onClick={() => setKind(k)}>
                  {KIND_META[k].label}
                </button>
              ))}
            </div>
            {check && !check.ok && <p className={styles.error}>{check.message}</p>}
          </div>
        )}
        <div className={styles.inputRow}>
          <button type="button" className={styles.clip} aria-label="사진·PDF 첨부" onClick={() => fileRef.current?.click()}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M16.5 7.5l-7.8 7.8a2 2 0 0 0 2.8 2.8l8-8a4 4 0 0 0-5.7-5.7l-8 8a6 6 0 0 0 8.5 8.5L21 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </button>
          <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => pick(Array.from(e.target.files ?? []))} />
          <textarea
            className={styles.input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={photosOnly ? "말로 덧붙여도 돼요 (예: 어렵게)" : files.length ? "예: 2-4에 넣어 줘 / 내일까지 외워야 해" : "예: 오늘 어려운 문제 많이 풀래"}
            rows={1}
            maxLength={1000}
            enterKeyHint="send"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (ready) void (photosOnly ? photoAction("send") : send());
              }
            }}
          />
          <button type="button" className={styles.send} aria-label="보내기" disabled={!ready} onClick={() => (photosOnly ? photoAction("send") : send())}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>
      {allOpen && changes && (
        <div className={styles.sheetBack} role="dialog" aria-modal="true" aria-label="오늘 AI가 바꾼 것" onClick={(e) => e.target === e.currentTarget && setAllOpen(false)}>
          <div className={styles.sheet}>
            <header className={styles.sheetHead}>
              <b>오늘 AI가 바꾼 것</b>
              <button type="button" aria-label="닫기" onClick={() => setAllOpen(false)}>
                ✕
              </button>
            </header>
            <div className={styles.links}>
              {changes.map((c) => (
                <ChangeCard key={c.id} link={{ label: c.label, href: c.href ?? undefined, kind: c.kind, id: c.undoable ? c.id : undefined }} undone={c.undone || undone.has(c.id)} canUndo={c.undoable} busy={undoing === c.id} onUndo={() => undo(c.id)} />
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** 바꾼 것 카드 (시안 A + C): 종류 표시 · 무엇을 · 열기/풀기 · 되돌리기. 종류가 없으면 그냥 가는 버튼. */
function ChangeCard({ link, undone, canUndo, busy, onUndo }: { link: Link; undone: boolean; canUndo: boolean; busy: boolean; onUndo: () => void }) {
  const k = link.kind ? KIND[link.kind] : null;
  const go = link.href ? (link.href.includes("/study/") ? (link.kind === "redo" || !link.kind ? "열기" : "풀기") : "열기") : null;
  return (
    <div className={styles.card} data-tone={undone ? "gone" : (k?.tone ?? "plain")}>
      {link.href && !undone ? (
        <PushLink href={link.href} className={styles.cardMain}>
          <i aria-hidden="true">{k?.mark ?? "›"}</i>
          <span>{link.label}</span>
          <em>{go}</em>
        </PushLink>
      ) : (
        <span className={styles.cardMain}>
          <i aria-hidden="true">{undone ? "↩" : (k?.mark ?? "·")}</i>
          <span>{undone ? `되돌렸어요 · ${link.label}` : link.label}</span>
        </span>
      )}
      {canUndo && !undone && link.id && (
        <button type="button" className={styles.undo} onClick={onUndo} disabled={busy}>
          {busy ? "…" : "되돌리기"}
        </button>
      )}
    </div>
  );
}

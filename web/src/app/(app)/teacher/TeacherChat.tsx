"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Mascot, useBuddyLine } from "@/components/Mascot";
import { PushLink } from "@/components/PushLink";
import { checkFiles, KIND_META, type MaterialKind } from "@/lib/materials";
import type { ChatMessage } from "@/lib/server/teacher";
import { SUBJECTS, type SubjectId } from "@/lib/setup";
import { guessKind, guessSubject, kindsFor, materialTitle } from "@/lib/teacherIntent";
import { uploadMaterial } from "@/lib/uploadClient";
import { useKeyboardInset } from "@/lib/keyboard";
import styles from "./teacher.module.css";

type Link = { label: string; href?: string };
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
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * AI 선생님, like Notion AI but your buddy: talk, give PDFs/photos ("과학에 이 문제집 추가해줘"),
 * and "쌤이 이거 나온대" marks concepts so they come earlier and harder in the plan.
 */
export function TeacherChat({ history, subjects, hasKey, ask }: { history: (ChatMessage & { links?: Link[] })[]; subjects: SubjectId[]; hasKey: boolean; ask?: string }) {
  const [messages, setMessages] = useState<Shown[]>(history);
  const [text, setText] = useState(ask ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [kind, setKind] = useState<MaterialKind | null>(null);
  const [subject, setSubject] = useState<SubjectId | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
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
  }, [messages.length, busy, history.length]);

  const isPdf = files.some((f) => f.type === "application/pdf");
  const shownKind = kind ?? (files.length ? guessKind(text, isPdf) : null);
  const shownSubject = subject ?? guessSubject(text, subjects);
  const check = files.length && shownKind ? checkFiles(shownKind, files) : null;
  const ready = !busy && (text.trim().length > 0 || files.length > 0) && (!files.length || (check?.ok && (!KIND_META[shownKind!].needsSubject || shownSubject)));

  function pick(list: File[]) {
    setFiles(list);
    setKind(null);
    setSubject(null);
  }

  async function send(retry?: { text: string; materialId: string | null }) {
    if (busy) return;
    const body = retry?.text ?? text.trim();
    let materialId = retry?.materialId ?? null;
    if (!retry) {
      setMessages((m) => [...m, { id: localId--, role: "me", body: body || `${files.length > 1 ? `파일 ${files.length}개` : files[0]?.name}를 보냈어요`, material_id: null, created_at: "" }]);
      setText("");
    } else {
      setMessages((m) => m.filter((x) => x.retry !== retry));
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
      const r = await fetch("/api/teacher", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: body, materialId }) });
      const res = (await r.json()) as { ok: boolean; reason?: string; reply?: ChatMessage; done?: Link[]; jobs?: Record<string, unknown>[] };
      if (!res.ok || !res.reply) throw Object.assign(new Error("ai"), { reason: res.reason ?? "failed" });
      setMessages((m) => [...m, { ...res.reply!, links: res.done }]);
      // 노션 AI처럼: 오래 걸리는 일(벼락치기 만들기, 자료를 단원에 넣기)은 이어서 바로 한다
      for (const job of res.jobs ?? []) if (alive.current) await runJob(job);
    } catch (e) {
      const reason = (e as { reason?: string }).reason ?? "failed";
      setMessages((m) => [
        ...m,
        { id: localId--, role: "buddy", body: FAILED[reason] ?? FAILED.failed, material_id: null, created_at: "", failed: reason, retry: reason === "nokey" || reason === "invalid" ? undefined : { text: body, materialId } },
      ]);
    } finally {
      setBusy(null);
    }
  }

  /** A long job the assistant decided on, with a progress line while it works. */
  async function runJob(job: Record<string, unknown>) {
    const note = (body: string, extra: Partial<Shown> = {}) =>
      setMessages((m) => [...m, { id: localId--, role: "buddy", body, material_id: null, created_at: "", ...extra }]);
    setBusy(job.kind === "cram" ? "⚡ 벼락치기 돌다리 만드는 중… (1~2분)" : "📎 자료를 단원에 넣는 중… (사진 한 장에 20초쯤)");
    for (let attempt = 0; attempt < 3 && alive.current; attempt++) {
      const r = await call("/api/teacher/job", job);
      if (r?.ok) return note("다 했어! 눌러서 바로 시작해.", { links: [{ label: String(r.label), href: String(r.href) }] });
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
                    {m.links.map((l) =>
                      l.href ? (
                        <PushLink key={l.label} href={l.href} className={styles.chip}>
                          {l.label}
                        </PushLink>
                      ) : (
                        <span key={l.label} className={styles.chip} data-plain>
                          {l.label}
                        </span>
                      ),
                    )}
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
        {busy && (
          <li className={styles.buddy} aria-live="polite">
            <Mascot mood="think" size={36} />
            <p className={styles.typing}>{busy}</p>
          </li>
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
        {files.length > 0 && (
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
            placeholder={files.length ? "예: 2-4에 넣어 줘 / 내일까지 외워야 해" : "예: 오늘 어려운 문제 많이 풀래"}
            rows={1}
            maxLength={1000}
            enterKeyHint="send"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (ready) void send();
              }
            }}
          />
          <button type="button" className={styles.send} aria-label="보내기" disabled={!ready} onClick={() => send()}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}

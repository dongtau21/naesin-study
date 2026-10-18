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
import { onFailure, RATE_WAIT_MS, whenVisible } from "@/lib/aiLoop";
import styles from "./teacher.module.css";

type Shown = ChatMessage & {
  link?: string; emphasized?: string[]; wantsPhoto?: boolean; materialId?: string | null; failed?: string; retry?: { text: string; materialId: string | null } };

const SUGGESTIONS = ["쌤이 이거 시험에 꼭 나온대", "과학에 문제집 추가해줘", "오늘 뭐부터 하면 돼?", "관계대명사 what 쉽게 설명해줘"];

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
export function TeacherChat({ history, subjects, hasKey }: { history: ChatMessage[]; subjects: SubjectId[]; hasKey: boolean }) {
  const [messages, setMessages] = useState<Shown[]>(history);
  const [text, setText] = useState("");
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
      const res = (await r.json()) as { ok: boolean; reason?: string; reply?: ChatMessage; emphasized?: string[]; wantsPhoto?: boolean };
      if (!res.ok || !res.reply) throw Object.assign(new Error("ai"), { reason: res.reason ?? "failed" });
      setMessages((m) => [...m, { ...res.reply!, emphasized: res.emphasized, wantsPhoto: res.wantsPhoto, materialId }]);
      // like Notion AI: what was given or marked goes straight into the path
      if (materialId || res.emphasized?.length) await follow(materialId);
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

  /** After a turn: read the new material, make its questions, then lay today's stones again. */
  async function follow(materialId: string | null) {
    const note = (body: string, extra: Partial<Shown> = {}) =>
      setMessages((m) => [...m, { id: localId--, role: "buddy", body, material_id: null, created_at: "", ...extra }]);
    if (materialId) {
      for (let guard = 0, retry = 0; guard < 200 && alive.current; guard++) {
        const r = await call(`/api/materials/${materialId}/read`, {});
        // a slow AI answer: try the same pages twice more before giving up
        const next = r?.ok ? null : onFailure(r?.reason as string | undefined, retry);
        if (next === "retry" || next === "rate") {
          if (next === "retry") retry++;
          setBusy(next === "rate" ? "📖 AI가 1분 한도에 걸려서 30초 쉬었다 이어서 읽어요…" : `📖 AI 답이 끊겨서 다시 부르는 중… (${retry}/2)`);
          await wait(next === "rate" ? RATE_WAIT_MS : 4000);
          await whenVisible();
          continue;
        }
        retry = 0;
        if (!r?.ok) {
          note("자료를 읽다가 멈췄어요. 자료 화면에서 이어서 읽을 수 있어요.", { materialId, failed: "read" });
          return;
        }
        const total = Number(r.total ?? 0);
        setBusy(total ? `📖 자료 읽는 중… ${Number(r.progress ?? 0)}/${total}` : "📖 자료 읽는 중…");
        if (r.status === "done") break;
        if (r.busy) await wait(3000);
      }
      let made = 0;
      for (let rounds = 0, empty = 0; rounds < 120 && alive.current; rounds++) {
        const r = await call("/api/questions/generate", {});
        if (!r?.ok) break; // the questions screen can finish it later
        made += Number(r.made ?? 0);
        setBusy(`✏️ 문제 만드는 중… ${made}개`);
        if (!r.remaining) break;
        if (r.busy) await wait(4000);
        else if (!r.made && ++empty >= 4) break;
      }
      if (!alive.current) return;
      if (made) note(`새 문제 ${made}개 만들었어!`);
    }
    // today's plan exists → lay the stones again with the same condition (done stones stay)
    const today = await call("/api/today");
    const plan = today?.plan as { condition: number } | null | undefined;
    if (!alive.current) return;
    if (plan) {
      setBusy("🪨 돌다리 다시 놓는 중…");
      const r = await call("/api/today", { condition: plan.condition });
      setBusy(null);
      note(r?.ok ? "오늘 돌다리를 다시 놓았어! 홈에서 확인해 봐." : "돌다리를 다시 놓지 못했어. 홈에서 '다시 짜기'를 눌러 줘.", { link: "/" });
    } else {
      note("내일 계획부터 바로 반영할게! 오늘 계획을 짜면 지금 바로 들어가.", { link: "/today" });
    }
  }

  return (
    <section className={styles.chat} aria-label="AI 선생님">
      <header className={styles.head}>
        <Mascot mood="happy" size={44} />
        <div>
          <h1>AI 선생님</h1>
          <p>자료 주기 · 시험 나올 것 알려주기 · 모르는 것 묻기</p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            className={styles.clear}
            disabled={!!busy}
            onClick={async () => {
              // first tap asks, second tap clears (⭐ marks stay in the plan)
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
            {hello} 수업에서 &quot;이거 나온다&quot; 한 거나, 필기·문제집·PDF를 여기로 줘. 계획에 바로 넣을게!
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
              <Mascot mood={m.failed ? "sad" : m.emphasized?.length ? "cheer" : "happy"} size={36} />
              <div>
                <p>{m.body}</p>
                {!!m.emphasized?.length && (
                  <ul className={styles.marks}>
                    {m.emphasized.map((n) => (
                      <li key={n}>⭐ 쌤 강조 · {n}</li>
                    ))}
                  </ul>
                )}
                {m.materialId && (
                  <PushLink href={`/materials/${m.materialId}`} className={styles.chip}>
                    올린 자료 읽는 거 보기
                  </PushLink>
                )}
                {m.wantsPhoto && (
                  <button type="button" className={styles.chip} onClick={() => fileRef.current?.click()}>
                    📷 사진 보내기
                  </button>
                )}
                {m.link && (
                  <PushLink href={m.link} className={styles.chip}>
                    {m.link === "/" ? "홈에서 보기" : "오늘 계획 짜기"}
                  </PushLink>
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
            placeholder="예: 과학 이 프린트 시험에 나온대"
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

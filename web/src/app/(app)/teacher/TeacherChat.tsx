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

type Shown = ChatMessage & { emphasized?: string[]; wantsPhoto?: boolean; materialId?: string | null; failed?: string; retry?: { text: string; materialId: string | null } };

const SUGGESTIONS = ["쌤이 이거 시험에 꼭 나온대", "과학에 문제집 추가해줘", "오늘 뭐부터 하면 돼?", "관계대명사 what 쉽게 설명해줘"];

const FAILED: Record<string, string> = {
  nokey: "AI 키가 아직 없어요. 설정에서 무료 키를 넣으면 대화할 수 있어요.",
  quota: "오늘 AI 한도가 찼어요. 내일 다시 이야기해요.",
  invalid: "AI 키가 맞지 않아요. 설정에서 키를 다시 넣어 주세요.",
  failed: "AI가 대답하지 않았어요. 다시 보내 볼까요?",
  saved: "대화를 저장하지 못했어요. 다시 보내 볼까요?",
};

let localId = -1;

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

  return (
    <section className={styles.chat} aria-label="AI 선생님">
      <header className={styles.head}>
        <Mascot mood="happy" size={44} />
        <div>
          <h1>AI 선생님</h1>
          <p>자료 주기 · 시험 나올 것 알려주기 · 모르는 것 묻기</p>
        </div>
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

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button";
import { goBack } from "@/lib/nav";
import type { Person, PersonStatus } from "@/lib/server/people";
import base from "../settings.module.css";
import styles from "./people.module.css";

const SITE = "https://www.naesinstudy.cloud";

function joined(at: string) {
  const d = new Date(at);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 가입`;
}

/** 친구 승인: who's waiting (approve / refuse), who's in (pause), and an invite link to send. */
export function PeopleScreen({ people: initial }: { people: Person[] }) {
  const router = useRouter();
  const [people, setPeople] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const waiting = people.filter((p) => p.status === "pending");
  const inside = people.filter((p) => p.status === "approved");
  const paused = people.filter((p) => p.status === "paused");

  async function change(p: Person, status: PersonStatus) {
    if (busy) return;
    setBusy(p.id);
    setFailed(null);
    try {
      const res = await fetch(`/api/people/${p.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) });
      if (!res.ok) throw new Error("save");
      setPeople((list) => list.map((x) => (x.id === p.id ? { ...x, status } : x)));
      router.refresh();
    } catch {
      setFailed(p.id);
    } finally {
      setBusy(null);
    }
  }

  async function invite() {
    const text = "경성을 명문고로 — 같이 내신 공부하자! 구글로 로그인하면 내가 승인해 줄게.";
    try {
      if (navigator.share) {
        await navigator.share({ title: "경성을 명문고로", text, url: SITE });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${SITE}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // closing the share sheet isn't an error
    }
  }

  function card(p: Person) {
    return (
      <li key={p.id} className={styles.person}>
        <div className={styles.who}>
          <b>{p.name ?? "이름 없음"}</b>
          <span>{p.email}</span>
          <span>
            {[p.school, p.grade ? `${p.grade}학년` : null].filter(Boolean).join(" ")}
            {p.school || p.grade ? " · " : ""}
            {joined(p.created_at)}
          </span>
        </div>
        <div className={styles.actions}>
          {p.status === "pending" && (
            <>
              <Button variant="primary" busy={busy === p.id} onClick={() => change(p, "approved")}>
                승인
              </Button>
              <Button variant="ghost" disabled={busy === p.id} onClick={() => change(p, "paused")}>
                거절
              </Button>
            </>
          )}
          {p.status === "approved" && (
            <Button variant="ghost" busy={busy === p.id} onClick={() => change(p, "paused")}>
              멈추기
            </Button>
          )}
          {p.status === "paused" && (
            <Button variant="ghost" busy={busy === p.id} onClick={() => change(p, "approved")}>
              다시 허용
            </Button>
          )}
        </div>
        {failed === p.id && (
          <p className={base.error} role="alert">
            바꾸지 못했어요. 다시 눌러 주세요.
          </p>
        )}
      </li>
    );
  }

  return (
    <div className={base.screen}>
      <header className={base.header}>
        <button type="button" className={base.back} aria-label="뒤로" onClick={() => goBack(router)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1 className={base.title}>친구 승인</h1>
      </header>

      <div className={styles.invite}>
        <p>친구가 구글로 로그인하면 여기에 떠요. 승인하면 친구 화면이 바로 넘어가요.</p>
        <Button variant="primary" onClick={invite}>
          {copied ? "링크를 복사했어요" : "친구 초대 링크 보내기"}
        </Button>
      </div>

      <section className={base.group}>
        <h2 className={base.groupTitle}>승인 기다려요 {waiting.length > 0 && <span className={styles.count}>{waiting.length}</span>}</h2>
        {waiting.length ? <ul className={styles.list}>{waiting.map(card)}</ul> : <p className={styles.empty}>기다리는 사람이 없어요.</p>}
      </section>

      <section className={base.group}>
        <h2 className={base.groupTitle}>함께하는 친구 {inside.length}명</h2>
        {inside.length ? <ul className={styles.list}>{inside.map(card)}</ul> : <p className={styles.empty}>아직 아무도 없어요. 초대 링크를 보내 보세요.</p>}
      </section>

      {paused.length > 0 && (
        <section className={base.group}>
          <h2 className={base.groupTitle}>멈춘 계정</h2>
          <ul className={styles.list}>{paused.map(card)}</ul>
        </section>
      )}
    </div>
  );
}

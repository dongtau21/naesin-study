"use client";

import { TOUR } from "@/lib/tour";
import { OPEN_EVENT, RELEASES } from "@/lib/whatsNew";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PushLink } from "@/components/PushLink";
import { forgetTopBar } from "@/components/RememberedTopBar";
import { getBuddy } from "@/lib/buddies";
import { goBack } from "@/lib/nav";
import { savePrefs, type Prefs } from "@/lib/prefs";
import { playCorrect, setSoundEnabled } from "@/lib/sound";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { NotifySettings } from "./NotifySettings";
import styles from "./settings.module.css";

type Me = { name: string | null; school: string | null; grade: number | null };

export function SettingsScreen({
  me,
  prefs,
  version,
  admin = null,
  aiKey = null,
}: {
  me: Me;
  prefs: Prefs;
  version: string;
  /** only for the one who approves friends: how many are waiting */
  admin?: { waiting: number } | null;
  /** my saved Gemini key (last 4 only) and whether group work may use it */
  aiKey?: { last4: string; shared: boolean } | null;
}) {
  const router = useRouter();
  const [sound, setSound] = useState(prefs.sound);
  const [saveFailed, setSaveFailed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const saveSeq = useRef(0);
  // 소리·알림이 서로의 저장을 덮지 않게 마지막으로 저장한 설정을 기억
  const latest = useRef(prefs);
  const [shared, setShared] = useState(aiKey?.shared ?? false);
  const [shareFailed, setShareFailed] = useState<string | null>(null);

  async function toggleShare() {
    const next = !shared;
    setShared(next);
    setShareFailed(null);
    try {
      const res = (await (await fetch("/api/setup/key/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ share: next }) })).json()) as { ok: boolean; reason?: string };
      if (!res.ok) {
        setShared(!next);
        setShareFailed(res.reason === "setup" ? "아직 준비가 안 됐어요. 관리자가 Supabase에서 SQL 0015를 실행하면 켤 수 있어요." : "바꾸지 못했어요. 다시 시도해 주세요.");
      }
    } catch {
      setShared(!next);
      setShareFailed("바꾸지 못했어요. 인터넷을 확인하고 다시 시도해 주세요.");
    }
  }

  // The page brings fresh prefs from the server; make the sound engine match what the switch shows.
  useEffect(() => setSoundEnabled(prefs.sound), [prefs.sound]);

  async function toggleSound() {
    const next = !sound;
    setSound(next);
    setSoundEnabled(next);
    if (next) playCorrect();
    setSaveFailed(false);
    const seq = ++saveSeq.current;
    latest.current = { ...latest.current, sound: next };
    const { ok } = await savePrefs(createBrowserSupabase(), latest.current);
    if (seq === saveSeq.current) setSaveFailed(!ok); // only the latest save decides
  }

  async function logout() {
    if (leaving) return;
    setLeaving(true);
    setLogoutFailed(false);
    const { error } = await createBrowserSupabase().auth.signOut();
    if (error) {
      setLeaving(false);
      setLogoutFailed(true);
      return;
    }
    forgetTopBar();
    router.replace("/login");
  }

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <button type="button" className={styles.back} aria-label="뒤로" onClick={() => goBack(router)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1 className={styles.title}>설정</h1>
      </header>

      <section className={styles.group} aria-labelledby="g-account">
        <h2 id="g-account" className={styles.groupTitle}>
          계정
        </h2>
        <div className={styles.rows}>
          <Row label="이름" value={me.name ?? "—"} />
          <Row label="학교" value={me.school ?? "—"} />
          <Row label="학년" value={me.grade ? `${me.grade}학년` : "—"} />
          <PushLink href="/setup/group?edit=1" className={styles.rowButton}>
            <span>우리 그룹</span>
            <span className={styles.value}>친구·같이 쓰는 자료</span>
          </PushLink>
          {admin && (
            <PushLink href="/settings/admin" className={styles.rowButton}>
              <span>관리자 패널</span>
              <span className={styles.value}>{admin.waiting ? `${admin.waiting}명 기다려요` : "초대하기"}</span>
            </PushLink>
          )}
          <button type="button" className={styles.rowButton} onClick={logout} disabled={leaving}>
            로그아웃
          </button>
        </div>
        {logoutFailed && (
          <p className={styles.error} role="alert">
            로그아웃하지 못했어요. 다시 시도해 주세요.
          </p>
        )}
      </section>

      <section className={styles.group} aria-labelledby="g-screen">
        <h2 id="g-screen" className={styles.groupTitle}>
          화면·소리
        </h2>
        <div className={styles.rows}>
          <div className={styles.row}>
            <span id="sound-label">소리</span>
            <button
              type="button"
              role="switch"
              aria-checked={sound}
              aria-labelledby="sound-label"
              className={styles.switch}
              onClick={toggleSound}
            >
              <i />
            </button>
          </div>
          <Row label="움직임 줄이기" value="기기 설정을 따라요" />
          <PushLink href="/setup/buddy?edit=1" className={styles.rowButton}>
            <span>도와주는 친구</span>
            <span className={styles.value}>{getBuddy(prefs.buddy).name}</span>
          </PushLink>
          <PushLink href="/placement" className={styles.rowButton}>
            <span>내 실력 다시 확인</span>
            <span className={styles.value}>과목마다 3문제</span>
          </PushLink>
          <button type="button" className={styles.rowButton} onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>
            <span>업데이트 소식</span>
            <span className={styles.value}>{RELEASES[0].date} ✨</span>
          </button>
        </div>
        {saveFailed && (
          <p className={styles.error} role="alert">
            저장하지 못했어요. 다시 시도해 주세요.
          </p>
        )}
      </section>

      <NotifySettings
        initial={prefs.notify}
        onSave={async (notify) => {
          latest.current = { ...latest.current, notify };
          return (await savePrefs(createBrowserSupabase(), latest.current)).ok;
        }}
      />

      <section className={styles.group} aria-labelledby="g-ai">
        <h2 id="g-ai" className={styles.groupTitle}>
          AI
        </h2>
        <div className={styles.rows}>
          <PushLink href="/setup/key?edit=1" className={styles.rowButton}>
            <span>AI 열쇠</span>
            <span className={styles.value}>{aiKey ? `연결됨 …${aiKey.last4}` : "연결하기"}</span>
          </PushLink>
          {aiKey && (
            <div className={styles.row}>
              <span id="share-label">그룹 공동 작업에 내 키 쓰기</span>
              <button type="button" role="switch" aria-checked={shared} aria-labelledby="share-label" className={styles.switch} onClick={toggleShare}>
                <i />
              </button>
            </div>
          )}
        </div>
        <p className={styles.hint}>켜 두면 친구들이 올린 자료를 읽고 문제 만들 때 내 무료 한도도 같이 써요. 내 자료도 친구들 한도로 빨리 끝나요.</p>
        {shareFailed && (
          <p className={styles.error} role="alert">
            {shareFailed}
          </p>
        )}
      </section>

      <section className={styles.group} aria-labelledby="g-help">
        <h2 id="g-help" className={styles.groupTitle}>
          도움말
        </h2>
        <div className={styles.rows}>
          <PushLink href="/tour" className={styles.rowButton}>
            <span>사용설명서 · 앱 둘러보기</span>
            <span className={styles.value}>{TOUR.length}장</span>
          </PushLink>
          <PushLink href="/admission" className={styles.rowButton}>
            <span>입시 · 대학 찾기</span>
            <span className={styles.value}>내신 계산기 · 수시 · 정시</span>
          </PushLink>
          <PushLink href="/shop" className={styles.rowButton}>
            <span>상점</span>
            <span className={styles.value}>💎 휴식권 · 꾸미기</span>
          </PushLink>
          <Row label="버전" value={version} />
        </div>
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <span className={styles.value}>{value}</span>
    </div>
  );
}

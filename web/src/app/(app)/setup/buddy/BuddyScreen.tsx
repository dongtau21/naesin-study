"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Mascot, MascotSays } from "@/components/Mascot";
import { SetupFrame } from "@/components/SetupFrame";
import { BUDDIES, type BuddyId } from "@/lib/buddies";
import { goBack, goForward } from "@/lib/nav";
import { loadPrefs, savePrefs } from "@/lib/prefs";
import { SAVE_FAILED } from "@/lib/setupClient";
import { createBrowserSupabase } from "@/lib/supabase/client";
import styles from "./buddy.module.css";

/** "누가 도와줄까요?" — first setup step, and settings → 도와주는 친구 (`edit`). */
export function BuddyScreen({ initial = null, edit = false }: { initial?: BuddyId | null; edit?: boolean }) {
  const router = useRouter();
  const [picked, setPicked] = useState<BuddyId | null>(initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const sending = useRef(false);
  const buddy = BUDDIES.find((b) => b.id === picked);

  async function save() {
    if (!picked || sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailed(false);
    const supabase = createBrowserSupabase();
    const prefs = await loadPrefs(supabase);
    const { ok } = await savePrefs(supabase, { ...prefs, buddy: picked });
    if (!ok) {
      sending.current = false;
      setBusy(false);
      setFailed(true);
      return;
    }
    router.refresh(); // every screen's character follows the new choice
    if (edit) goBack(router);
    else goForward(router, "/setup");
  }

  return (
    <SetupFrame
      step={edit ? undefined : "buddy"}
      progress={edit ? 100 : undefined}
      progressLabel={edit ? "도와주는 친구" : undefined}
      title="누가 도와줄까요?"
      action={{ label: buddy ? `${buddy.name}랑 할래요` : "친구를 골라 주세요", onClick: save, disabled: !picked, busy }}
    >
      <div className={styles.says}>
        {buddy ? (
          <MascotSays buddy={buddy.id} mood="cheer">
            {buddy.lines.pick}
          </MascotSays>
        ) : (
          <p className={styles.hint}>시험까지 옆에서 같이 공부할 친구예요. 나중에 설정에서 바꿀 수 있어요.</p>
        )}
      </div>
      <div className={styles.grid} role="radiogroup" aria-label="도와주는 친구">
        {BUDDIES.map((b) => (
          <button
            key={b.id}
            type="button"
            role="radio"
            aria-checked={picked === b.id}
            className={styles.card}
            onClick={() => setPicked(b.id)}
          >
            <Mascot buddy={b.id} mood={picked === b.id ? "cheer" : "happy"} size={84} className={styles.pic} />
            <b>{b.name}</b>
            <span>{b.blurb}</span>
          </button>
        ))}
      </div>
      {failed && (
        <p className={styles.error} role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </SetupFrame>
  );
}

"use client";

import Image from "next/image";
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { buddyPicture, DEFAULT_BUDDY, getBuddy, type BuddyId, type Moment, type Mood } from "@/lib/buddies";
import styles from "./Mascot.module.css";

export type { Mood };

const BuddyContext = createContext<BuddyId>(DEFAULT_BUDDY);

/** Days since 1970 on the 4am study clock (same on server and phone). */
function studyDay() {
  return Math.floor((Date.now() + (9 - 4) * 3_600_000) / 86_400_000);
}
const noSubscribe = () => () => {};
/** The clock is read on the phone only: a prerender must never touch Date.now() (cacheComponents). */
function useStudyDay() {
  return useSyncExternalStore(noSubscribe, studyDay, () => 0);
}

/** The app layout passes the chosen buddy (profiles.prefs.buddy) down to every Mascot. */
export function BuddyProvider({ buddy, children }: { buddy: BuddyId; children: ReactNode }) {
  return <BuddyContext.Provider value={buddy}>{children}</BuddyContext.Provider>;
}

/** The helper character (Chiikawa friends, used privately). Each mood has its own picture and motion. */
export function Mascot({
  mood = "happy",
  size = 112,
  className,
  buddy: override,
  seed,
}: {
  mood?: Mood;
  size?: number;
  className?: string;
  /** Show this buddy instead of the chosen one (the picker). */
  buddy?: BuddyId;
  /** Which of the mood's stickers; defaults to today, so the face changes day to day. */
  seed?: number;
}) {
  const chosen = useContext(BuddyContext);
  const buddy = override ?? chosen;
  const day = useStudyDay();
  return (
    <Image
      unoptimized
      key={buddy}
      src={buddyPicture(buddy, mood, seed ?? day)}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      priority
      draggable={false}
      className={[styles.mascot, className].filter(Boolean).join(" ")}
      data-mood={mood}
    />
  );
}

/** Character + speech bubble, the way Duolingo's owl talks at the top of a setup screen. */
export function MascotSays({ mood, buddy, children }: { mood?: Mood; buddy?: BuddyId; children: ReactNode }) {
  return (
    <div className={styles.says}>
      <Mascot mood={mood} buddy={buddy} size={104} />
      {/* key: a new line pops in like a new speech bubble */}
      <p key={String(children)} className={styles.bubble} aria-live="polite">
        {children}
      </p>
    </div>
  );
}

/** What the chosen buddy says at this moment, in their own voice. */
export function useBuddyLine(moment: Moment): string {
  return getBuddy(useContext(BuddyContext)).lines[moment];
}

/** The chosen buddy's id (screens that keep their own lines per buddy, like the tour). */
export function useBuddyId(): BuddyId {
  return useContext(BuddyContext);
}

"use client";

import Image from "next/image";
import { createContext, useContext, type ReactNode } from "react";
import { buddyPicture, DEFAULT_BUDDY, getBuddy, type BuddyId, type Moment, type Mood } from "@/lib/buddies";
import styles from "./Mascot.module.css";

export type { Mood };

const BuddyContext = createContext<BuddyId>(DEFAULT_BUDDY);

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
}: {
  mood?: Mood;
  size?: number;
  className?: string;
  /** Show this buddy instead of the chosen one (the picker). */
  buddy?: BuddyId;
}) {
  const chosen = useContext(BuddyContext);
  const buddy = override ?? chosen;
  return (
    <Image
      key={buddy}
      src={buddyPicture(buddy, mood)}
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

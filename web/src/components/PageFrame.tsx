import { ViewTransition, type ReactNode } from "react";
import { BackSwipe } from "./BackSwipe";
import styles from "./PageFrame.module.css";

const SLIDE = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" };

/** Every page sits in one of these. "pushed" pages slide and can be swiped back; tabs switch instantly. */
export function PageFrame({ kind, children }: { kind: "tab" | "pushed"; children: ReactNode }) {
  return (
    <ViewTransition enter={SLIDE} exit={SLIDE} default="none">
      <div className={kind === "tab" ? styles.tab : styles.pushed}>
        {kind === "pushed" && <BackSwipe />}
        {children}
      </div>
    </ViewTransition>
  );
}

import { ViewTransition, type ReactNode } from "react";
import { BackSwipe } from "./BackSwipe";
import styles from "./PageFrame.module.css";

const SLIDE = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" };

/** Every page sits in one of these. "pushed" pages slide and can be swiped back; tabs switch instantly. */
/** wide: 아이패드 가로처럼 아주 넓으면 2단으로 쓰는 화면 */
export function PageFrame({ kind, wide, children }: { kind: "tab" | "pushed"; wide?: boolean; children: ReactNode }) {
  return (
    <ViewTransition enter={SLIDE} exit={SLIDE} default="none">
      <div className={`${kind === "tab" ? styles.tab : styles.pushed}${wide ? ` ${styles.wide}` : ""}`}>
        {kind === "pushed" && <BackSwipe />}
        {children}
      </div>
    </ViewTransition>
  );
}

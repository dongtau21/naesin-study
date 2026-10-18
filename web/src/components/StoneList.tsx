import type { CSSProperties } from "react";
import type { Stone } from "@/lib/planner";
import { STONE_MINUTES } from "@/lib/planner";
import { SUBJECTS } from "@/lib/setup";
import { STAGE_LABEL } from "@/lib/todayView";
import styles from "./StoneList.module.css";

/** Today's stones as a list (intro and lever). New rows slide in as the list grows. */
export function StoneList({ stones }: { stones: Stone[] }) {
  return (
    <ol className={styles.list}>
      {stones.map((s, i) => {
        const subject = SUBJECTS.find((x) => x.id === s.subject);
        return (
          <li key={s.id} className={styles.row} style={{ "--c": subject?.color ?? "var(--blue)" } as CSSProperties}>
            <span className={styles.badge} aria-hidden="true">
              {i + 1}
            </span>
            <span className={styles.text}>
              <b>{s.title}</b>
              <span>
                {subject?.name} · {STAGE_LABEL[s.stage]} · {STONE_MINUTES}분
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

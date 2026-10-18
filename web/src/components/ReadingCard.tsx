import { buttonClassName } from "@/components/Button";
import { PushLink } from "@/components/PushLink";
import styles from "./states/states.module.css";

/** Home: a material of mine is still being read — offer to continue (reading runs while that screen is open). */
export function ReadingCard({ id, title, progress, total }: { id: string; title: string; progress: number; total: number }) {
  return (
    <section className={styles.state}>
      <div className={styles.text}>
        <h1 className={styles.title}>AI가 자료를 읽는 중이에요</h1>
        <p className={styles.body}>
          {title}
          {total > 0 ? ` · ${progress}/${total}` : ""}
        </p>
      </div>
      <div className={styles.action}>
        <PushLink href={`/materials/${id}`} className={buttonClassName("primary")}>
          이어서 읽기
        </PushLink>
      </div>
    </section>
  );
}

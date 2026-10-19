import lesson from "../../lesson/[id]/lesson.module.css";
import styles from "./pack.module.css";

const TAG = /^\[(고난도|심화|서술형|심화 서술형)\]\s*/;

/** Lays a workbook-style prompt out the way a test paper does: 발문, then the 자료 box, then the <보기> box.
 *  Prompts are plain strings: the first line is the 발문, the rest is 자료, and "ㄱ. … ㄴ. …" starts <보기>. */
export function QuestionText({ prompt, source }: { prompt: string; source?: string }) {
  const nl = prompt.indexOf("\n");
  let stem = nl < 0 ? prompt : prompt.slice(0, nl);
  const rest = nl < 0 ? "" : prompt.slice(nl + 1).trim();
  const tag = stem.match(TAG)?.[1];
  if (tag) stem = stem.replace(TAG, "");

  const at = rest.search(/(^|\s)ㄱ\.\s/);
  const material = (at < 0 ? rest : rest.slice(0, at)).trim();
  const bogi = at < 0 ? [] : rest.slice(at).trim().split(/\s+(?=[ㄴㄷㄹㅁ]\.\s)/);

  return (
    <div className={styles.question}>
      {(tag || source) && (
        <p className={styles.qMeta}>
          {tag && <span className={styles.qTag}>{tag}</span>}
          {source && <span className={styles.qSource}>출처 · {source}</span>}
        </p>
      )}
      <h1 className={`${lesson.prompt} ${styles.qStem}`}>{stem}</h1>
      {material && <div className={`${styles.qBox} ${styles.pre}`}>{material}</div>}
      {bogi.length > 0 && (
        <div className={styles.qBogi}>
          <span className={styles.qBogiLabel}>보기</span>
          {bogi.map((b) => (
            <p key={b}>{b}</p>
          ))}
        </div>
      )}
    </div>
  );
}

export const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦"];

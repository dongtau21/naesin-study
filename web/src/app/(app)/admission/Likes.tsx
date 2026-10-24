"use client";

import { predict, to9, type Fit, type Scores } from "@/lib/admission";
import { FitBadge } from "./UnivFinder";
import styles from "./admission.module.css";

type Liked = Scores["likes"][number] & { i: number; fit?: Fit; chance?: number; gap?: number };

/**
 * 관심 대학 (대입닷컴식 리포트): ☆ 한 학과들을 지금 내 성적으로 다시 비교 — 여유 많은 순.
 * 성적이 바뀌면 바로 다시 계산된다.
 */
export function Likes({ scores, average, onChange, onFind }: { scores: Scores; average: number | null; onChange: (s: Scores) => void; onFind: () => void }) {
  const my9 = average ? to9(average) : null;
  const list: Liked[] = scores.likes
    .map((l, i) => ({ ...l, i, ...(my9 && l.cut70 ? predict([{ year: l.year ?? "", cut50: null, cut70: l.cut70 }], my9) : {}) }))
    .sort((a, b) => (b.gap ?? -99) - (a.gap ?? -99));

  if (!list.length)
    return (
      <div className={styles.panel}>
        <section className={styles.how}>
          <b>아직 관심 대학이 없어요</b>
          <p className={styles.hint}>대학 찾기 결과에서 ☆를 누르면 여기 모여서, 내 성적이 바뀔 때마다 안정·적정·소신·상향이 다시 계산돼요.</p>
          <button type="button" className={styles.go} onClick={onFind}>
            🎓 대학 찾으러 가기
          </button>
        </section>
      </div>
    );

  return (
    <div className={styles.panel}>
      <section className={styles.resultHead}>
        <b>내 관심 대학 {list.length}곳</b>
        <p>{my9 ? `내 성적(9등급제 약 ${my9})으로 여유 많은 순이에요.` : "내신 계산기에 성적을 넣으면 합격 가능성이 같이 떠요."}</p>
      </section>
      <ul className={styles.univList}>
        {list.map((l) => (
          <li key={`${l.univ}|${l.dept}|${l.type}`} className={styles.univ}>
            <div className={styles.univHead}>
              <div>
                <b>{l.univ}</b>
                <span>
                  {l.dept} · {l.type}
                  {l.year ? ` · ${l.year}` : ""}
                </span>
              </div>
              <FitBadge fit={l.fit} chance={l.chance} />
              <button type="button" className={styles.star} aria-pressed aria-label="관심 대학에서 빼기" onClick={() => onChange({ ...scores, likes: scores.likes.filter((_, k) => k !== l.i) })}>
                ★
              </button>
            </div>
            <p className={styles.gap}>
              70% 컷 {l.cut70 ?? "—"}
              {typeof l.gap === "number" ? ` · ${l.gap >= 0 ? `${l.gap.toFixed(2)}등급 여유` : `${Math.abs(l.gap).toFixed(2)}등급 더 필요`}` : ""}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

"use client";

import { useState, type CSSProperties } from "react";
import { FIT_COLOR, FITS, likeFit, to9, type Fit, type Scores } from "@/lib/admission";
import ipsi from "./ipsi.module.css";

type Liked = Scores["likes"][number] & { i: number; pred: ReturnType<typeof likeFit> };

/** 관심 대학 하나를 평균 a(5등급제)로 다시 계산 (저장된 컷은 9등급 예상 70% 컷) */
// 5등급 환산값(인서울 자료집)이 있으면 그걸로, 없으면 9등급 예상 70% 컷으로 (lib/admission likeFit)
const rate = (l: Scores["likes"][number], a: number | null) => likeFit(l, a);
const RANK: Record<Fit, number> = { 안정: 4, 적정: 3, 소신: 2, 도전: 1, 위험: 0 };

/**
 * 관심 대학 (시안 v3 · 이대로 "색으로 구분하는 합격 가능성"): ☆ 한 학과들을 색 띠 목록으로 (가능성 높은 순),
 * 아래 "만약에" 막대(이대로 If-시뮬레이션) — 평균을 움직이면 목록 색이 바로 바뀌고 몇 곳이 올라오는지 알려 준다.
 */
export function Likes({ scores, average, onChange, onFind }: { scores: Scores; average: number | null; onChange: (s: Scores) => void; onFind: () => void }) {
  const [shift, setShift] = useState(0);
  const what = average ? Math.round(Math.min(5, Math.max(1, average + shift)) * 100) / 100 : null;
  const list: Liked[] = scores.likes.map((l, i) => ({ ...l, i, pred: rate(l, what) })).sort((a, b) => (b.pred?.chance ?? -1) - (a.pred?.chance ?? -1));
  const up = shift ? scores.likes.filter((l) => {
    const now = rate(l, average)?.fit;
    const then = rate(l, what)?.fit;
    return now && then && RANK[then] > RANK[now];
  }) : [];
  const down = shift ? scores.likes.filter((l) => {
    const now = rate(l, average)?.fit;
    const then = rate(l, what)?.fit;
    return now && then && RANK[then] < RANK[now];
  }) : [];

  if (!list.length)
    return (
      <section className={ipsi.empty}>
        <b>아직 관심 대학이 없어요</b>
        <p>대학 찾기 결과에서 ☆를 누르면 여기 모여서, 내 성적이 바뀔 때마다 색이 다시 칠해져요.</p>
        <button type="button" className={ipsi.go} style={{ padding: "0 20px" }} onClick={onFind}>
          대학 찾으러 가기
        </button>
      </section>
    );

  return (
    <>
      <header className={ipsi.edHead}>
        <span className={ipsi.edPill}>✦ 관심 대학 {list.length}곳</span>
        <h2>
          내 점수로 갈 수 있는
          <br />
          대학이 있을까?
        </h2>
        <p>{average ? "합격 가능성 높은 순으로 색을 나눴어요." : "내 성적에 등급을 넣으면 색이 칠해져요."}</p>
      </header>

      {average && (
        <section className={ipsi.grade}>
          <h3>{shift ? "만약 내 평균이" : "지금 내 내신 평균"}</h3>
          <div className={`${ipsi.big} ${ipsi.num}`}>
            {what?.toFixed(2)}
            <small>등급 · 9등급제 약 {to9(what!)}</small>
          </div>
        </section>
      )}

      <div className={ipsi.legend}>
        {[...FITS].reverse().map((f) => (
          <span key={f} style={{ "--c": FIT_COLOR[f] } as CSSProperties}>
            <i />
            {f}
          </span>
        ))}
      </div>

      <ul className={ipsi.list}>
        {list.map((l) => (
          <li key={`${l.univ}|${l.dept}|${l.type}`} className={ipsi.item} style={{ "--c": l.pred ? FIT_COLOR[l.pred.fit] : "#cbd5e1" } as CSSProperties}>
            <div>
              <small>
                {l.type}
                {typeof l.s5 === "number" && typeof l.o5 === "number" ? ` · 5등급 컷 ${l.s5.toFixed(2)}~${l.o5.toFixed(2)}` : l.cut70 ? ` · 예상 70%컷 ${l.cut70}` : ""}
              </small>
              <b>
                {l.univ} {l.dept}
              </b>
            </div>
            <em className={ipsi.num}>
              {l.pred ? l.pred.fit : "—"}
              {l.pred && <small>{l.pred.chance}%</small>}
            </em>
            <button type="button" className={ipsi.star} aria-pressed aria-label={`${l.univ} ${l.dept} 관심 대학에서 빼기`} onClick={() => onChange({ ...scores, likes: scores.likes.filter((_, k) => k !== l.i) })}>
              ★
            </button>
          </li>
        ))}
      </ul>

      {average && (
        <section className={ipsi.ifCard}>
          <small>만약에</small>
          <h3>기말에서 평균이 이만큼 바뀌면?</h3>
          <input type="range" min={-50} max={50} step={5} value={-shift * 100} onChange={(e) => setShift(-Number(e.target.value) / 100)} aria-label="평균 바꿔 보기" />
          <div className={ipsi.ifScale}>
            <span>0.5 내림</span>
            <span>지금</span>
            <span>0.5 오름</span>
          </div>
          <p>
            {!shift ? (
              "막대를 오른쪽으로 밀면 평균이 오를 때 목록 색이 어떻게 바뀌는지 바로 보여요."
            ) : up.length ? (
              <>
                평균 <b>{what?.toFixed(2)}</b>이면 → <b>{up.map((l) => l.univ).join(" · ")}</b> 판정이 한 단계 이상 올라와요.
              </>
            ) : down.length ? (
              <>
                평균 <b>{what?.toFixed(2)}</b>이면 → <b>{down.map((l) => l.univ).join(" · ")}</b> 판정이 내려가요.
              </>
            ) : (
              <>
                평균 <b>{what?.toFixed(2)}</b>이어도 판정은 그대로예요. 가능성 %만 바뀌어요.
              </>
            )}
          </p>
        </section>
      )}
    </>
  );
}

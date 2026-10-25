"use client";

import { type CSSProperties } from "react";
import { FIT_COLOR, FIT_RANGE, FITS, predict, to9, type Fit, type Prediction, type Scores } from "@/lib/admission";
import ipsi from "./ipsi.module.css";

type Like = Scores["likes"][number];
type Card = Like & { key: string; pred: Prediction | null };

/** 수시 6장 추천 비율: 안정 2 · 적정 2 · 소신 1 · 도전 1 (위험은 안 씀) */
const MIX: Partial<Record<Fit, number>> = { 안정: 2, 적정: 2, 소신: 1, 도전: 1 };
const keyOf = (l: Like) => `${l.univ}|${l.dept}|${l.type}`;
/** 막대 칸 색: 안정(진한 보라) → 위험(연보라) — 바이브온 합격권 막대 그대로 */
const BAND: Record<Fit, string> = { 안정: "#7A1FFF", 적정: "#8A3FFF", 소신: "#A574FF", 도전: "#CDB5FF", 위험: "#E9DFFF" };

/** 관심 대학에서 6장 자동 고르기: 판정마다 추천 수만큼 가능성 높은 순 → 모자라면 남은 것 중 가능성 높은 순 (위험 빼고) */
export function autoSix(cards: Card[]): string[] {
  const pool = cards.filter((c) => c.pred && c.pred.fit !== "위험").sort((a, b) => b.pred!.chance - a.pred!.chance);
  const picked: string[] = [];
  for (const f of FITS) for (const c of pool.filter((x) => x.pred!.fit === f).slice(0, MIX[f] ?? 0)) picked.push(c.key);
  for (const c of pool) if (picked.length < 6 && !picked.includes(c.key)) picked.push(c.key);
  return picked.slice(0, 6);
}

/**
 * 수시 6장 (시안 v3 섹션 5 A · 바이브온 학종ON 합격 예측): 관심 대학 중 6장을 골라 카드마다 "적정권 (예상 합격률은 60~80%예요.)" +
 * 진한 보라 → 연보라 5칸 막대에 내 칸 빨간 점선. 위에 6장 균형(안정 2 · 적정 2 · 소신 1 · 도전 1 기준)과 한 줄 조언.
 */
export function SixCards({ scores, average, onChange, onFind }: { scores: Scores; average: number | null; onChange: (s: Scores) => void; onFind: () => void }) {
  const my9 = average ? to9(average) : null;
  const cards: Card[] = scores.likes.map((l) => ({ ...l, key: keyOf(l), pred: my9 && l.cut70 ? predict([{ year: l.year ?? "", cut50: null, cut70: l.cut70 }], my9) : null }));
  const chosen = (scores.six ?? []).filter((k) => cards.some((c) => c.key === k));
  const six = chosen.map((k) => cards.find((c) => c.key === k)!).sort((a, b) => (b.pred?.chance ?? -1) - (a.pred?.chance ?? -1));
  const rest = cards.filter((c) => !chosen.includes(c.key)).sort((a, b) => (b.pred?.chance ?? -1) - (a.pred?.chance ?? -1));
  const save = (keys: string[]) => onChange({ ...scores, six: keys.slice(0, 6) });
  const count = (f: Fit) => six.filter((c) => c.pred?.fit === f).length;
  const advice = !six.length
    ? ""
    : count("안정") === 0
      ? "안정이 한 장도 없어요. 6장 다 떨어질 수 있으니 안정 1~2장은 꼭 넣어요."
      : count("위험") + count("도전") >= 3
        ? "도전 · 위험이 절반이에요. 소신이나 적정으로 몇 장 바꾸는 게 좋아요."
        : six.length < 6
          ? `${6 - six.length}장 더 고를 수 있어요.`
          : "균형 좋아요. 기말 성적이 바뀌면 판정도 같이 바뀌어요.";

  if (!cards.length)
    return (
      <section className={ipsi.empty}>
        <b>관심 대학부터 모아요</b>
        <p>대학 찾기 결과에서 ☆를 누른 대학 중에서 수시 6장을 짜요.</p>
        <button type="button" className={ipsi.go} style={{ padding: "0 20px" }} onClick={onFind}>
          대학 찾으러 가기
        </button>
      </section>
    );

  return (
    <>
      <h3 className={ipsi.vbNum} style={{ marginTop: 8 }}>
        <i>#1</i>수시 카드 {six.length}장
      </h3>
      <section className={ipsi.sixHead}>
        <div className={ipsi.sixMix}>
          {(["안정", "적정", "소신", "도전"] as Fit[]).map((f) => (
            <div key={f} style={{ "--c": FIT_COLOR[f] } as CSSProperties} data-ok={count(f) >= (MIX[f] ?? 0) || undefined}>
              <small>{f}</small>
              <b className={ipsi.num}>
                {count(f)}
                <span>/{MIX[f]}</span>
              </b>
            </div>
          ))}
        </div>
        <p>{advice || "아래 관심 대학에서 + 를 누르거나 자동으로 골라요."}</p>
        <button type="button" className={ipsi.violetBtn} style={{ height: 44, fontSize: 15 }} onClick={() => save(autoSix(cards))} disabled={!my9}>
          {my9 ? "추천 비율로 자동 고르기" : "내 성적을 넣으면 자동으로 골라요"}
        </button>
      </section>

      {six.map((c) => (
        <section key={c.key} className={ipsi.band}>
          <div className={ipsi.bandHead}>
            <div>
              <h4 style={{ color: c.pred ? FIT_COLOR[c.pred.fit] : undefined }}>
                {c.pred ? `${c.pred.fit}권` : "판정 없음"} <small>{c.pred ? `(예상 합격률은 ${FIT_RANGE[c.pred.fit]}예요.)` : "(성적을 넣으면 떠요)"}</small>
              </h4>
              <p>
                {c.univ} {c.dept} · {c.type}
              </p>
            </div>
            <button type="button" className={ipsi.star} aria-label={`${c.univ} ${c.dept} 6장에서 빼기`} onClick={() => save(chosen.filter((k) => k !== c.key))}>
              ✕
            </button>
          </div>
          {c.pred && (
            <div className={ipsi.lvs}>
              {FITS.map((f) => (
                <div key={f} className={ipsi.lv} data-on={c.pred!.fit === f || undefined}>
                  <span>{f}</span>
                  <i style={{ background: BAND[f] }} />
                  <span>{c.pred!.fit === f ? `${c.pred!.chance}%` : FIT_RANGE[f]}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      ))}

      {rest.length > 0 && (
        <>
          <h3 className={ipsi.vbNum}>
            <i>#2</i>관심 대학에서 고르기
          </h3>
          <ul className={ipsi.list} style={{ paddingTop: 0 }}>
            {rest.map((c) => (
              <li key={c.key} className={ipsi.item} style={{ "--c": c.pred ? FIT_COLOR[c.pred.fit] : "#cbd5e1" } as CSSProperties}>
                <div>
                  <small>{c.type}</small>
                  <b>
                    {c.univ} {c.dept}
                  </b>
                </div>
                <em className={ipsi.num}>
                  {c.pred ? c.pred.fit : "—"}
                  {c.pred && <small>{c.pred.chance}%</small>}
                </em>
                <button type="button" className={ipsi.star} aria-label={`${c.univ} ${c.dept} 6장에 넣기`} disabled={chosen.length >= 6} onClick={() => save([...chosen, c.key])}>
                  ＋
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

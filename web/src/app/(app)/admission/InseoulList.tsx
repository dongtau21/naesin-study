"use client";

import { useState, type CSSProperties } from "react";
import { FIT_COLOR, FITS, fit5, type Fit, type Scores } from "@/lib/admission";
import type { InseoulRow } from "@/lib/server/inseoul";
import { FitBadge } from "./FitBadge";
import ipsi from "./ipsi.module.css";

const short = (u: string) => u.replace("대학교", "대").replace("서울캠퍼스", "").replace("인문캠퍼스", "").replace("성의교정", "");

/**
 * 인서울 자료집 결과 (AI 없이 바로): 모집단위마다 9등급 50% 컷 · 5등급 환산(보수~낙관) · 내 5등급 평균으로 판정 %.
 * 내 성적이 있으면 가능성 높은 순, 없으면 컷 순. ☆ = 관심 대학 (5등급 환산값까지 저장 → 관심 대학 · 수시 6장도 같은 기준).
 */
export function InseoulList({ rows, source, asked, avg, scores, onChange, onMore }: { rows: InseoulRow[]; source: string; asked: string; avg: number | null; scores: Scores; onChange: (s: Scores) => void; onMore: (() => void) | null }) {
  const [shown, setShown] = useState(40);
  const list = rows.map((r) => ({ r, f: avg ? fit5(avg, r.s, r.o) : null }));
  if (avg) list.sort((a, b) => b.f!.chance - a.f!.chance || a.r.g9 - b.r.g9);
  const counts = list.reduce<Partial<Record<Fit, number>>>((m, x) => (x.f ? { ...m, [x.f.fit]: (m[x.f.fit] ?? 0) + 1 } : m), {});
  const key = (r: InseoulRow) => `${r.u}|${r.d}|${r.t}`;
  const liked = (r: InseoulRow) => scores.likes.some((l) => `${l.univ}|${l.dept}|${l.type}` === key(r));
  const toggle = (r: InseoulRow) =>
    onChange({
      ...scores,
      likes: liked(r) ? scores.likes.filter((l) => `${l.univ}|${l.dept}|${l.type}` !== key(r)) : [...scores.likes, { univ: r.u, dept: r.d, type: r.t, year: "2026", s5: r.s, o5: r.o }].slice(0, 30),
    });

  return (
    <>
      <section className={ipsi.sumHead}>
        <b>
          {asked} · 인서울 {rows.length}개 모집단위
        </b>
        <p>바로 찾았어요 (AI 안 씀). 9등급 50% 컷은 대학어디가 2026학년도 결과, 5등급은 그걸 환산한 예측 참고치예요 — 보수~낙관 사이가 오차 범위.</p>
        {avg && (
          <div className={ipsi.counts}>
            <span>
              내 5등급 평균 <b className={ipsi.num}>{avg}</b> 기준
            </span>
            {FITS.map((f) =>
              counts[f] ? (
                <em key={f} style={{ "--c": FIT_COLOR[f] } as CSSProperties}>
                  {f} {counts[f]}
                </em>
              ) : null,
            )}
          </div>
        )}
      </section>
      <ul className={ipsi.cards}>
        {list.slice(0, shown).map(({ r, f }) => (
          <li key={key(r)} className={ipsi.card}>
            <div className={ipsi.cardHead}>
              <div>
                <b>
                  {short(r.u)} {r.d}
                </b>
                <span>
                  {r.k === "교과" ? "학생부교과" : "학생부종합"} · {r.t}
                </span>
              </div>
              <FitBadge fit={f?.fit} chance={f?.chance} />
              <button type="button" className={ipsi.star} aria-pressed={liked(r)} aria-label="관심 대학" onClick={() => toggle(r)}>
                {liked(r) ? "★" : "☆"}
              </button>
            </div>
            <div className={`${ipsi.kv} ${ipsi.num}`} style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
              <div>
                <small>9등급 50%컷</small>
                <b>{r.g9.toFixed(2)}</b>
              </div>
              <div>
                <small>5등급 보수</small>
                <b>{r.s.toFixed(2)}</b>
              </div>
              <div>
                <small>5등급 낙관</small>
                <b>{r.o.toFixed(2)}</b>
              </div>
            </div>
            {r.s <= 1 && <p className={ipsi.note}>보수값 1.00 — 이 구간은 내신 등급만으로 갈리지 않아요. 세특 · 면접 · 수능 최저가 더 중요해요.</p>}
          </li>
        ))}
      </ul>
      {list.length > shown && (
        <button type="button" className={ipsi.ghost} style={{ margin: "10px 16px 0", width: "calc(100% - 32px)" }} onClick={() => setShown(shown + 40)}>
          {list.length - shown}개 더 보기
        </button>
      )}
      {onMore && (
        <button type="button" className={ipsi.go} style={{ margin: "10px 16px 0", width: "calc(100% - 32px)" }} onClick={onMore}>
          입학처 원본 PDF까지 AI로 더 찾기 (30~40초)
        </button>
      )}
      <p className={ipsi.note} style={{ margin: "10px 16px 0" }}>
        출처: {source}. 대학마다 반영 교과가 달라 숫자를 그대로 비교하면 안 되고, 지원 전엔 모집요강을 꼭 확인해요.
      </p>
    </>
  );
}

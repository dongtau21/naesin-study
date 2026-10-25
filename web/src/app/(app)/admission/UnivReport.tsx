"use client";

import { useEffect, type CSSProperties } from "react";
import { FIT_COLOR, FIT_RANGE, FITS, predict, to9, type Fit } from "@/lib/admission";
import type { Source } from "@/app/api/admission/route";
import type { Group } from "./UnivFinder";
import ipsi from "./ipsi.module.css";

const HEAD: Record<Fit, string> = {
  안정: "합격선보다 여유 있어요. 안정 지원으로 좋아요.",
  적정: "합격선 근처예요. 해 볼 만한 적정 지원이에요.",
  소신: "적정선엔 조금 못 미치지만, 도전해 볼 만한 범위예요.",
  도전: "합격선과 거리가 있어요. 한두 장만 도전으로 써요.",
  위험: "지금 성적으로는 많이 어려워요. 다른 대학과 같이 봐요.",
};

/** 게이지 왼쪽(위험) → 오른쪽(안정) 순서와 구간 (%) */
const ARC: { fit: Fit; from: number; to: number }[] = [
  { fit: "위험", from: 0, to: 10 },
  { fit: "도전", from: 10, to: 30 },
  { fit: "소신", from: 30, to: 60 },
  { fit: "적정", from: 60, to: 80 },
  { fit: "안정", from: 80, to: 100 },
];
const pt = (deg: number, r: number) => [100 + r * Math.cos((deg * Math.PI) / 180), 100 - r * Math.sin((deg * Math.PI) / 180)].map((v) => Math.round(v * 10) / 10);

/** 대입닷컴식 바늘 게이지: 다섯 칸은 같은 폭, 바늘은 내 % 가 그 칸 안 어디쯤인지 */
function Gauge({ chance, fit }: { chance: number; fit: Fit }) {
  const k = ARC.findIndex((a) => a.fit === fit);
  const a = ARC[k];
  const deg = 180 - (k + Math.min(1, Math.max(0, (chance - a.from) / (a.to - a.from)))) * 36;
  const [nx, ny] = pt(deg, 54);
  return (
    <svg viewBox="-14 0 228 120" role="img" aria-label={`합격 가능성 ${chance}퍼센트, ${fit}`}>
      {ARC.map((s, i) => {
        const [x1, y1] = pt(180 - i * 36 - 1, 70);
        const [x2, y2] = pt(180 - (i + 1) * 36 + 1, 70);
        const [lx, ly] = pt(180 - i * 36 - 18, 92);
        return (
          <g key={s.fit}>
            <path d={`M${x1} ${y1} A70 70 0 0 1 ${x2} ${y2}`} fill="none" stroke={FIT_COLOR[s.fit]} strokeWidth="20" opacity={s.fit === fit ? 1 : 0.85} />
            <text x={lx} y={ly + 4} fontSize="10.5" fontWeight="700" textAnchor="middle" fill={FIT_COLOR[s.fit]}>
              {s.fit}
            </text>
          </g>
        );
      })}
      <line x1="100" y1="100" x2={nx} y2={ny} stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
      <circle cx="100" cy="100" r="6" fill="#fff" stroke="#1e293b" strokeWidth="3" />
    </svg>
  );
}

/**
 * 예측 리포트 (시안 v3 · 대입닷컴 예측 리포트): [1] 금색 상자 — 예상 컷 · 내 등급 · 판정 게이지 · 해석,
 * [2] 해마다 입결 카드, [3] 기말 성적 시나리오(평균 ±0.2 → 판정이 어떻게 바뀌나). 숫자는 전부 앱이 계산 (lib/admission predict).
 */
export function UnivReport({ group, avg, sources, onClose }: { group: Group; avg: number | null; sources: Source[]; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", esc);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const five = group.rows[0].scale === "5";
  const mine = (a: number) => (five ? a : to9(a));
  const p = group.pred;
  const years = [...group.rows].slice(0, 5).reverse();
  const c50 = p ? p.est - 0.52 * p.sd : null;
  const trust = !p ? "" : p.years >= 3 ? "높은 신뢰도" : p.years === 2 ? "보통 신뢰도" : "낮은 신뢰도";
  const scen = avg
    ? [
        { label: "평균 0.2 오르면", a: Math.max(1, avg - 0.2) },
        { label: "지금 수준", a: avg, now: true },
        { label: "평균 0.2 내리면", a: Math.min(5, avg + 0.2) },
      ].map((s) => ({ ...s, p: predict(group.rows, mine(s.a)) }))
    : [];

  return (
    <div className={ipsi.sheet} role="dialog" aria-modal="true" aria-label={`${group.univ} ${group.dept} 예측 리포트`} onClick={onClose}>
      <div className={ipsi.sheetBody} onClick={(e) => e.stopPropagation()}>
        <header className={ipsi.repHead}>
          <h2>
            {group.univ} {group.dept}({group.type}) 예측 리포트
          </h2>
          <span className={ipsi.precise}>정밀 예측</span>
          <button type="button" className={ipsi.iconBtn} aria-label="닫기" onClick={onClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        {p && avg ? (
          <section className={ipsi.sec} data-gold>
            <h3>
              [1] 성적 종합 평가 · 합격 가능성
              <span className={ipsi.badge} data-soft>
                {trust}
              </span>
              <span className={ipsi.badge}>{p.years}개년 데이터</span>
              <span className={ipsi.badge}>폭 ±{p.sd.toFixed(2)}</span>
            </h3>
            <div className={`${ipsi.four} ${ipsi.num}`}>
              <div>
                <small>예상 70%컷</small>
                <b>{p.est.toFixed(2)}</b>
              </div>
              <div>
                <small>예상 50%컷</small>
                <b>{c50!.toFixed(2)}</b>
              </div>
              <div>
                <small>내 등급{five ? "" : " (9등급)"}</small>
                <b className={p.gap < 0 ? ipsi.red : undefined}>{mine(avg).toFixed(2)}</b>
              </div>
              <div>
                <small>합격 가능성</small>
                <b style={{ color: FIT_COLOR[p.fit] }}>{p.chance}%</b>
              </div>
            </div>
            <div className={ipsi.split}>
              <div className={ipsi.say}>
                <b>{HEAD[p.fit]}</b>
                <p>{p.gap >= 0 ? `예상 70% 컷보다 ${p.gap.toFixed(2)}등급 여유가 있어요.` : `예상 70% 컷까지 ${Math.abs(p.gap).toFixed(2)}등급 더 올려야 해요.`} 합격자 대부분이 컷 ±{p.sd.toFixed(2)}등급 안에 있어요.</p>
                {p.trend !== null && p.trend !== 0 && <p>{p.trend > 0 ? `최근 컷이 ${p.trend.toFixed(2)} 내려가서(숫자가 커짐) 조금 쉬워졌어요. 다만 다음 해에 다시 오를 수 있어서 반만 반영했어요.` : `최근 컷이 ${Math.abs(p.trend).toFixed(2)} 올라가는 중이라(숫자가 작아짐) 보수적으로 봤어요.`}</p>}
                <p>{p.years}개년 입결을 최근 해일수록 크게(0.5 · 0.3 · 0.2) 섞어서 내년 컷을 예측했어요.{five ? "" : " 9등급제 입결이라 내 5등급 평균을 같은 백분위 자리로 바꿔 비교했어요."}</p>
              </div>
              <div className={ipsi.gauge} style={{ "--c": FIT_COLOR[p.fit] } as CSSProperties}>
                <Gauge chance={p.chance} fit={p.fit} />
                <strong>{p.fit}</strong>
                <span>합격 가능성 {p.chance}%</span>
              </div>
            </div>
          </section>
        ) : (
          <section className={ipsi.sec}>
            <h3>[1] 합격 가능성</h3>
            <p className={ipsi.note}>{avg ? "입결 숫자가 모자라서 예측을 못 했어요. 아래 연도별 숫자만 봐 주세요." : "내 성적을 넣으면 예상 컷 · 판정 게이지 · 시나리오까지 떠요."}</p>
          </section>
        )}

        <section className={ipsi.sec}>
          <h3>[2] 최근 입결 흐름</h3>
          <div className={`${ipsi.years} ${ipsi.num}`} style={{ "--n": years.length } as CSSProperties}>
            {years.map((r, i) => (
              <div key={`${r.year}-${i}`} data-now={i === years.length - 1 || undefined}>
                <h4>{r.year || "—"}</h4>
                <small>경쟁률</small>
                <b>{r.rate ?? "—"}</b>
                <small>70%컷</small>
                <b className={ipsi.red}>{r.cut70 ?? "—"}</b>
                <small>50%컷</small>
                <b>{r.cut50 ?? "—"}</b>
                <small>충원</small>
                <b className={ipsi.green}>{r.fill ?? "—"}</b>
              </div>
            ))}
          </div>
          <p className={ipsi.note}>
            출처{" "}
            {[...new Set(group.rows.map((r) => r.src))].map((n) =>
              sources[n - 1] ? (
                <a key={n} href={sources[n - 1].url} target="_blank" rel="noreferrer">
                  [{n}]{" "}
                </a>
              ) : null,
            )}
          </p>
        </section>

        {scen.length > 0 && scen.every((s) => s.p) && (
          <section className={ipsi.sec}>
            <h3>[3] 기말 성적 시나리오</h3>
            <div className={`${ipsi.scn} ${ipsi.num}`}>
              {scen.map((s) => (
                <div key={s.label} data-now={s.now || undefined} style={{ "--c": FIT_COLOR[s.p!.fit] } as CSSProperties}>
                  {s.label}
                  <b>{s.p!.fit}</b>
                  {s.a.toFixed(2)}등급 · {s.p!.chance}%{s.now && <br />}
                  {s.now && <em>지금</em>}
                </div>
              ))}
            </div>
            <p className={ipsi.note}>
              판정 구간: {FITS.map((f) => `${f} ${FIT_RANGE[f]}`).join(" · ")}. 지원 전엔 꼭 입학처 모집요강을 확인해요.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}

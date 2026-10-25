"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { FIT_COLOR, FITS, type Fit } from "@/lib/admission";
import type { Source } from "@/app/api/admission/route";
import ipsi from "./ipsi.module.css";

type Row = { univ: string; dept: string; gun: "가" | "나" | "다" | null; cut: number | null; fit: Fit; chance: number | null; kan: number | null; src: number | null };
type Result = { avg: number; rows: Row[]; summary: string; tips: string[]; sources: Source[] };

const FIELDS = ["인문", "자연", "사범", "상경", "의약"];
const REGIONS = ["", "부산·경남", "서울", "경기·인천", "대구·경북"];
/** 영어 등급 → 대표 환산 점수 (대학마다 다름: 흔한 모양으로) */
const ENGLISH = [100, 97, 92, 85, 76, 66, 55, 44, 33];
/** 대표 반영 비율 (%) — 인문형·자연형. 실제는 대학마다 다르다. */
const RATIO: Record<"인문" | "자연", { ko: number; ma: number; en: number; tam: number }> = {
  인문: { ko: 35, ma: 25, en: 20, tam: 20 },
  자연: { ko: 25, ma: 35, en: 20, tam: 20 },
};
const STEPS = ["배치 자료 검색 중", "대학별 백분위 컷 읽는 중", "내 점수랑 비교 중"];
const GUNS = ["전체", "가", "나", "다"] as const;

/**
 * 정시 예측 (시안 v3 섹션 5 B · 진학사 모의지원 리포트): 하늘색 머리에 "국 + 수 + 탐 = 평균" 숫자 줄,
 * 가·나·다군 탭, "01 내 합격 예측 결과" 문장 상자, 칸수 막대 표. 판정 · 가능성 · 칸은 컷이 있으면 앱이 규칙으로 (lib/admission jeongsiFit).
 */
export function JeongsiCheck() {
  const [s, setS] = useState({ korean: "", math: "", tam1: "", tam2: "", english: "2" });
  const [field, setField] = useState("인문");
  const [region, setRegion] = useState("부산·경남");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [gun, setGun] = useState<(typeof GUNS)[number]>("전체");

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((x) => Math.min(STEPS.length - 1, x + 1)), 5000);
    return () => clearInterval(t);
  }, [busy]);

  const n = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.min(100, Number(v))));
  const ko = n(s.korean);
  const ma = n(s.math);
  const t1 = n(s.tam1);
  const t2 = n(s.tam2);
  const tam = t1 !== null && t2 !== null ? (t1 + t2) / 2 : (t1 ?? t2);
  const en = Math.max(1, Math.min(9, Number(s.english) || 1));
  const filled = [ko, ma, tam].filter((x): x is number => x !== null);
  const avg = filled.length ? Math.round((filled.reduce((a, x) => a + x, 0) / filled.length) * 10) / 10 : null;
  const conv = (k: "인문" | "자연") => {
    if (ko === null || ma === null || tam === null) return null;
    const r = RATIO[k];
    return Math.round((ko * r.ko + ma * r.ma + ENGLISH[en - 1] * r.en + tam * r.tam) / 10);
  };

  async function run() {
    if (filled.length < 2) return setError("백분위를 두 과목 이상 넣어요");
    setBusy(true);
    setStep(0);
    setError(null);
    setResult(null);
    try {
      const body = { kind: "jeongsi", field, region, scores: { korean: ko, math: ma, tam1: t1, tam2: t2, english: en } };
      const r = (await (await fetch("/api/admission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json()) as { ok: boolean } & Result;
      if (r.ok) {
        setResult(r);
        setGun("전체");
      } else setError("AI가 바빠요. 잠시 뒤 다시 눌러 주세요.");
    } catch {
      setError("인터넷이 끊겼어요. 다시 눌러 주세요.");
    }
    setBusy(false);
  }

  const box = (k: keyof typeof s, label: string) => (
    <label className={ipsi.pctBox}>
      <small>{label}</small>
      <input inputMode="numeric" value={s[k]} placeholder={k === "english" ? "등급" : "백분위"} onChange={(e) => setS({ ...s, [k]: e.target.value.replace(/\D/g, "").slice(0, k === "english" ? 1 : 3) })} />
    </label>
  );

  const rows = (result?.rows ?? []).filter((r) => gun === "전체" || r.gun === gun).sort((a, b) => (b.chance ?? -1) - (a.chance ?? -1));
  const hasGun = (g: string) => g === "전체" || (result?.rows ?? []).some((r) => r.gun === g);
  const counts = FITS.map((f) => [f, rows.filter((r) => r.fit === f).length] as const).filter(([, c]) => c);

  return (
    <>
      <section className={ipsi.sky}>
        <h2>정시 모의지원</h2>
        <div className={`${ipsi.eq} ${ipsi.num}`}>
          <div>
            <small>국어</small>
            <b>{ko ?? "-"}</b>
          </div>
          <span>+</span>
          <div>
            <small>수학</small>
            <b>{ma ?? "-"}</b>
          </div>
          <span>+</span>
          <div>
            <small>탐구</small>
            <b>{tam ?? "-"}</b>
          </div>
          <span>=</span>
          <div>
            <small>평균 백분위</small>
            <b>{avg ?? "-"}</b>
          </div>
        </div>
        <div className={`${ipsi.eq2} ${ipsi.num}`}>
          <span>영어 {en}등급</span>
          <span>인문형 {conv("인문") ?? "—"}</span>
          <span>자연형 {conv("자연") ?? "—"}</span>
        </div>
      </section>

      <section className={ipsi.jhBody}>
        <div className={ipsi.pcts}>
          {box("korean", "국어")}
          {box("math", "수학")}
          {box("english", "영어")}
          {box("tam1", "탐구1")}
          {box("tam2", "탐구2")}
        </div>
        <p className={ipsi.jhHint}>성적표의 백분위를 넣어요 (영어는 등급). 고1은 통합사회 · 통합과학 백분위를 탐구에. 환산(1000점)은 대표 비율로 계산한 예시예요.</p>
        <div className={ipsi.pills} role="radiogroup" aria-label="계열" style={{ marginTop: 12 }}>
          {FIELDS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={field === f} data-jh onClick={() => setField(f)}>
              {f}
            </button>
          ))}
        </div>
        <div className={ipsi.pills} role="radiogroup" aria-label="지역" style={{ marginTop: 8 }}>
          {REGIONS.map((r) => (
            <button key={r || "all"} type="button" role="radio" aria-checked={region === r} data-jh onClick={() => setRegion(r)}>
              {r || "전국"}
            </button>
          ))}
        </div>
        <button type="button" className={ipsi.jhGo} onClick={run} disabled={busy}>
          모의지원 결과 보기
        </button>
      </section>

      {busy && (
        <div className={ipsi.working} aria-live="polite">
          <b>
            {field} · {region || "전국"} 배치 찾는 중
          </b>
          <ol>
            {STEPS.map((x, i) => (
              <li key={x} data-on={i === step || undefined} data-done={i < step || undefined}>
                {x}
                {i === step ? "…" : ""}
              </li>
            ))}
          </ol>
        </div>
      )}
      {error && (
        <p className={ipsi.error} role="alert">
          {error}
        </p>
      )}

      {result && (
        <>
          <nav className={ipsi.jhTabs} role="tablist" aria-label="모집군">
            {GUNS.filter(hasGun).map((g) => (
              <button key={g} type="button" role="tab" aria-selected={gun === g} onClick={() => setGun(g)}>
                {g === "전체" ? "전체" : `${g}군`}
              </button>
            ))}
          </nav>
          <section className={ipsi.jhBody}>
            <h3 className={ipsi.jhH}>
              <i>01</i>내 합격 예측 결과
            </h3>
            <p className={ipsi.jhBox}>
              {field} · {region || "전국"} 국수탐 평균 백분위 <b>{result.avg}</b>로 찾은 {rows.length}곳 중{" "}
              {counts.map(([f, c], i) => (
                <span key={f}>
                  {i ? " · " : ""}
                  <em style={{ color: FIT_COLOR[f] }}>{f}</em> {c}곳
                </span>
              ))}
              {counts.length ? "이에요." : "판정이 없어요."}
            </p>
            {rows.length === 0 ? (
              <p className={ipsi.jhHint}>공개 배치 자료에서 숫자를 못 찾았어요. 지역이나 계열을 바꿔 봐요.</p>
            ) : (
              <table className={ipsi.jhTable}>
                <thead>
                  <tr>
                    <th>대학 · 학과</th>
                    <th>백분위 컷</th>
                    <th>합격 안정성</th>
                    <th>판정</th>
                  </tr>
                </thead>
                <tbody className={ipsi.num}>
                  {rows.map((r, k) => (
                    <tr key={k}>
                      <td>
                        <b>{r.univ}</b>
                        <small>
                          {r.dept}
                          {r.gun ? ` · ${r.gun}군` : ""}
                          {r.src ? (
                            <>
                              {" "}
                              <a href={result.sources[r.src - 1]?.url} target="_blank" rel="noreferrer">
                                [{r.src}]
                              </a>
                            </>
                          ) : null}
                        </small>
                      </td>
                      <td>{r.cut ?? "—"}</td>
                      <td>
                        {r.kan ? (
                          <span className={ipsi.kan} aria-label={`${r.kan}칸`}>
                            {Array.from({ length: 9 }, (_, i) => (
                              <i key={i} data-on={i < r.kan! || undefined} />
                            ))}
                            <small>{r.kan}칸</small>
                          </span>
                        ) : (
                          <small>자료 없음</small>
                        )}
                      </td>
                      <td>
                        <span className={ipsi.fit} style={{ "--c": FIT_COLOR[r.fit] } as CSSProperties}>
                          {r.fit}
                          {r.chance !== null && <span>{r.chance}%</span>}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className={ipsi.jhTip}>
              <b>💡 해석 유의사항</b>
              <p>{result.summary}</p>
              {result.tips.length > 0 && (
                <ul>
                  {result.tips.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>
          {result.sources.length > 0 && (
            <section className={ipsi.sources}>
              <b>출처</b>
              <ol>
                {result.sources.map((x) => (
                  <li key={x.n}>
                    <a href={x.url} target="_blank" rel="noreferrer">
                      [{x.n}] {x.title}
                    </a>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </>
  );
}

"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { FIT_COLOR, type Fit } from "@/lib/admission";
import type { Source } from "@/app/api/admission/route";
import styles from "./admission.module.css";

type Result = { avg: number; rows: { univ: string; dept: string; cut: number | null; fit: Fit; src: number | null }[]; summary: string; tips: string[]; sources: Source[] };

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

/**
 * 정시 예측 (이대로·스카이트랙식): 모의고사 백분위(국·수·탐1·탐2) + 영어 등급 →
 * 국수탐 평균 · 인문형/자연형 대표 환산 점수(1000점) — 앱이 계산 · 공개 배치 자료로 대략 위치(안정~위험) + 출처.
 */
export function JeongsiCheck() {
  const [s, setS] = useState({ korean: "", math: "", tam1: "", tam2: "", english: "2" });
  const [field, setField] = useState("인문");
  const [region, setRegion] = useState("부산·경남");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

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
      if (r.ok) setResult(r);
      else setError("AI가 바빠요. 잠시 뒤 다시 눌러 주세요.");
    } catch {
      setError("인터넷이 끊겼어요. 다시 눌러 주세요.");
    }
    setBusy(false);
  }

  const field2 = (k: keyof typeof s, label: string) => (
    <label className={styles.pct}>
      {label}
      <input inputMode="numeric" value={s[k]} placeholder={k === "english" ? "등급" : "백분위"} onChange={(e) => setS({ ...s, [k]: e.target.value.replace(/\D/g, "").slice(0, k === "english" ? 1 : 3) })} />
    </label>
  );

  return (
    <div className={styles.panel}>
      <section className={styles.searchCard}>
        <b className={styles.searchTitle}>모의고사 성적</b>
        <div className={styles.pcts}>
          {field2("korean", "국어")}
          {field2("math", "수학")}
          {field2("english", "영어")}
          {field2("tam1", "탐구1")}
          {field2("tam2", "탐구2")}
        </div>
        <p className={styles.hint}>성적표의 백분위를 넣어요 (영어는 등급). 고1은 통합사회·통합과학 백분위를 탐구에 넣어요.</p>
        <div className={styles.chips} role="radiogroup" aria-label="계열">
          {FIELDS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={field === f} onClick={() => setField(f)}>
              {f}
            </button>
          ))}
        </div>
        <div className={styles.chips} role="radiogroup" aria-label="지역">
          {REGIONS.map((r) => (
            <button key={r || "all"} type="button" role="radio" aria-checked={region === r} onClick={() => setRegion(r)}>
              {r || "전국"}
            </button>
          ))}
        </div>
      </section>

      <section className={styles.summary}>
        <div className={styles.bigNum}>
          <small>국수탐 백분위 평균</small>
          <b>{avg ?? "—"}</b>
          <span>영어 {en}등급</span>
        </div>
        <div className={styles.convs}>
          {(["인문", "자연"] as const).map((k) => (
            <div key={k}>
              <small>{k}형 환산 (1000점)</small>
              <b>{conv(k) ?? "—"}</b>
              <span>
                국{RATIO[k].ko}·수{RATIO[k].ma}·영{RATIO[k].en}·탐{RATIO[k].tam}
              </span>
            </div>
          ))}
        </div>
        <p className={styles.hint}>대표 비율로 계산한 예시예요. 대학마다 반영 비율·영어 점수가 달라요.</p>
      </section>

      <button type="button" className={styles.go} onClick={run} disabled={busy}>
        📝 갈 수 있는 대학 보기
      </button>

      {busy && (
        <div className={styles.working} aria-live="polite">
          <span className={styles.spinner} aria-hidden="true" />
          <ul>
            {STEPS.map((x, i) => (
              <li key={x} data-on={i === step || undefined} data-done={i < step || undefined}>
                {i < step ? "✓ " : ""}
                {x}
                {i === step ? "…" : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {result && (
        <>
          <section className={styles.resultHead}>
            <b>
              {field} · {region || "전국"} · 평균 백분위 {result.avg}
            </b>
            <p>{result.summary}</p>
          </section>
          {result.rows.length === 0 ? (
            <p className={styles.empty}>공개 배치 자료에서 숫자를 못 찾았어요. 지역이나 계열을 바꿔 봐요.</p>
          ) : (
            <ul className={styles.univList}>
              {result.rows.map((r, k) => (
                <li key={k} className={styles.univ}>
                  <div className={styles.univHead}>
                    <div>
                      <b>{r.univ}</b>
                      <span>{r.dept}</span>
                    </div>
                    <span className={styles.fit} style={{ "--c": FIT_COLOR[r.fit] } as CSSProperties}>
                      <b>{r.fit}</b>
                    </span>
                  </div>
                  <p className={styles.gap}>
                    백분위 컷 {r.cut ?? "—"}
                    {r.src ? (
                      <>
                        {" · "}
                        <a href={result.sources[r.src - 1]?.url} target="_blank" rel="noreferrer">
                          출처 [{r.src}]
                        </a>
                      </>
                    ) : (
                      " · 자료 없음(대략)"
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {result.tips.length > 0 && (
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <b>💡 점수 올리기</b>
              </div>
              <ul className={styles.bullets}>
                {result.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          )}
          {result.sources.length > 0 && (
            <section className={styles.sources}>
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
    </div>
  );
}

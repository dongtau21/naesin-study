"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { FIT_COLOR, predict, to9, type Fit, type Prediction, type Scores } from "@/lib/admission";
import type { Source, UnivRow } from "@/app/api/admission/route";
import styles from "./admission.module.css";

const REGIONS = ["부산·경남", "서울", "경기·인천", "대구·경북", "대전·충청", "광주·전라", "강원", "제주"];
const FIELDS = ["사범", "인문", "사회", "상경", "공학", "자연", "의약", "간호", "예체능"];
const TYPES = ["학생부교과", "학생부종합", "지역인재", "논술"];
const QUICK = ["부산대", "부경대", "동아대", "경북대", "부산교대", "서울대", "연세대", "고려대"];
const STEPS = ["입학처 입시결과 PDF 찾는 중", "원본 PDF·공개 자료 읽는 중", "학과·연도별 50%·70% 컷 정리 중", "3개년 추세로 내년 컷 예측 중"];

type Result = { rows: UnivRow[]; summary: string; tips: string[]; sources: Source[]; my9: number | null };
type Group = { key: string; univ: string; dept: string; type: string; rows: UnivRow[]; pred?: Prediction | null };

/** 같은 대학·학과·전형은 한 카드로, 해마다 줄 (최근 해 먼저) */
function groupRows(rows: UnivRow[]): Group[] {
  const m = new Map<string, Group>();
  for (const r of rows) {
    const key = `${r.univ}|${r.dept}|${r.type}`;
    const g = m.get(key) ?? { key, univ: r.univ, dept: r.dept, type: r.type, rows: [] };
    g.rows.push(r);
    m.set(key, g);
  }
  return [...m.values()].map((g) => ({ ...g, rows: g.rows.sort((a, b) => b.year.localeCompare(a.year)) }));
}

export function FitBadge({ fit, chance }: { fit?: Fit; chance?: number }) {
  if (!fit) return null;
  return (
    <span className={styles.fit} style={{ "--c": FIT_COLOR[fit] } as CSSProperties}>
      <b>{fit}</b>
      {typeof chance === "number" && (
        <>
          <i aria-hidden="true">
            <i style={{ width: `${chance}%` }} />
          </i>
          <small>{chance}%</small>
        </>
      )}
    </span>
  );
}

/**
 * 대학 찾기 (대학어디가 입결 + 대입닷컴 합격 가능성 + 학과 비교): 대학·학과로 찾거나 지역·계열 칩으로 둘러보기.
 * 결과: 학과 카드마다 해마다 50%·70% 컷·경쟁률, 내 성적과 비교한 안정/적정/소신/상향 + 대략 합격 가능성, [n] 출처, ☆ 관심 대학.
 */
export function UnivFinder({ scores, average, onChange }: { scores: Scores; average: number | null; onChange: (s: Scores) => void }) {
  const [univ, setUniv] = useState("");
  const [dept, setDept] = useState("");
  const [region, setRegion] = useState("부산·경남");
  const [field, setField] = useState("사범");
  const [type, setType] = useState("학생부교과");
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [asked, setAsked] = useState("");

  const avg = average ?? (manual && Number(manual) >= 1 && Number(manual) <= 5 ? Number(manual) : null);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 4500);
    return () => clearInterval(t);
  }, [busy]);

  async function search(by: "name" | "browse", name?: string) {
    const u = name ?? univ;
    if (by === "name" && !u.trim()) return setError("대학 이름을 넣어요 (예: 부산대)");
    setBusy(true);
    setStep(0);
    setError(null);
    setResult(null);
    const body = by === "name" ? { kind: "univ", univ: u.trim(), dept: dept.trim(), type, average: avg } : { kind: "univ", region, field, type, average: avg };
    setAsked(by === "name" ? `${u.trim()} ${dept.trim()} · ${type}` : `${region} · ${field} · ${type}`);
    try {
      const r = (await (await fetch("/api/admission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json()) as { ok: boolean; reason?: string } & Result;
      if (!r.ok) setError(r.reason === "nosearch" ? "검색이 잠깐 막혔어요. 1분 뒤 다시 눌러 주세요." : "AI가 바빠요. 잠시 뒤 다시 눌러 주세요.");
      else setResult(r);
    } catch {
      setError("인터넷이 끊겼어요. 다시 눌러 주세요.");
    }
    setBusy(false);
  }

  const liked = (g: Group) => scores.likes.some((l) => l.univ === g.univ && l.dept === g.dept && l.type === g.type);
  function toggleLike(g: Group) {
    const top = g.rows[0];
    const likes = liked(g) ? scores.likes.filter((l) => !(l.univ === g.univ && l.dept === g.dept && l.type === g.type)) : [...scores.likes, { univ: g.univ, dept: g.dept, type: g.type, cut70: top.scale === "5" ? undefined : (groups.find((x) => x.key === g.key)?.pred?.est ?? top.cut70 ?? top.cut50 ?? undefined), year: top.year }].slice(0, 30);
    onChange({ ...scores, likes });
  }

  // 업체식 예측: 3개년 가중 평균 + 추세 → 내년 예상 70% 컷, 50→70 간격으로 폭 → 합격 가능성
  const my9 = avg ? (result?.my9 ?? to9(avg)) : null;
  const groups = (result ? groupRows(result.rows) : []).map((g) => ({ ...g, pred: avg ? predict(g.rows, g.rows[0].scale === "5" ? avg : my9!) : null }));
  if (avg) groups.sort((a, b) => (b.pred?.chance ?? -1) - (a.pred?.chance ?? -1));
  const counts = groups.reduce<Record<string, number>>((m, g) => {
    const f = g.pred?.fit;
    if (f) m[f] = (m[f] ?? 0) + 1;
    return m;
  }, {});

  return (
    <div className={styles.panel}>
      <section className={styles.searchCard}>
        <b className={styles.searchTitle}>대학·학과로 찾기</b>
        <div className={styles.searchRow}>
          <input value={univ} onChange={(e) => setUniv(e.target.value.slice(0, 30))} placeholder="대학 (예: 부산대)" aria-label="대학" onKeyDown={(e) => e.key === "Enter" && search("name")} />
          <input value={dept} onChange={(e) => setDept(e.target.value.slice(0, 40))} placeholder="학과 (예: 수학교육과, 비워도 돼요)" aria-label="학과" onKeyDown={(e) => e.key === "Enter" && search("name")} />
        </div>
        <div className={styles.chips} role="radiogroup" aria-label="전형">
          {TYPES.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)}>
              {t}
            </button>
          ))}
        </div>
        <button type="button" className={styles.go} onClick={() => search("name")} disabled={busy}>
          🔎 입결 찾기
        </button>
        <div className={styles.quick}>
          {QUICK.map((q) => (
            <button key={q} type="button" onClick={() => (setUniv(q), search("name", q))} disabled={busy}>
              {q}
            </button>
          ))}
        </div>
      </section>

      <section className={styles.searchCard}>
        <b className={styles.searchTitle}>지역·계열로 둘러보기</b>
        <div className={styles.chips} role="radiogroup" aria-label="지역">
          {REGIONS.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={region === r} onClick={() => setRegion(r)}>
              {r}
            </button>
          ))}
        </div>
        <div className={styles.chips} role="radiogroup" aria-label="계열">
          {FIELDS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={field === f} onClick={() => setField(f)}>
              {f}
            </button>
          ))}
        </div>
        <button type="button" className={styles.goGhost} onClick={() => search("browse")} disabled={busy}>
          {region} {field} 입결 보기
        </button>
      </section>

      {average === null && (
        <label className={styles.manual}>
          내 평균 등급 (5등급제)
          <input inputMode="decimal" value={manual} placeholder="예 1.86" onChange={(e) => setManual(e.target.value.replace(/[^\d.]/g, "").slice(0, 4))} />
          <small>내신 계산기에 넣으면 자동 · 넣으면 합격 가능성이 떠요</small>
        </label>
      )}

      {busy && (
        <div className={styles.working} aria-live="polite">
          <span className={styles.spinner} aria-hidden="true" />
          <b>{asked}</b>
          <ul>
            {STEPS.map((s, i) => (
              <li key={s} data-on={i === step || undefined} data-done={i < step || undefined}>
                {i < step ? "✓ " : ""}
                {s}
                {i === step ? "…" : ""}
              </li>
            ))}
          </ul>
          <small>입학처 원본 PDF까지 읽어서 30~40초쯤 걸려요</small>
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
            <b>{asked}</b>
            <p>{result.summary}</p>
            {avg && (
              <div className={styles.fitCounts}>
                <span>
                  내 성적 {avg} → 9등급제 약 <b>{result.my9 ?? to9(avg)}</b>
                </span>
                {(["안정", "적정", "소신", "상향"] as Fit[]).map((f) =>
                  counts[f] ? (
                    <em key={f} style={{ "--c": FIT_COLOR[f] } as CSSProperties}>
                      {f} {counts[f]}
                    </em>
                  ) : null,
                )}
              </div>
            )}
          </section>

          {groups.length === 0 ? (
            <p className={styles.empty}>공개 자료에서 숫자를 못 찾았어요. 학과 이름을 바꾸거나 전형을 바꿔서 다시 찾아봐요.</p>
          ) : (
            <ul className={styles.univList}>
              {groups.map((g) => (
                <li key={g.key} className={styles.univ}>
                  <div className={styles.univHead}>
                    <div>
                      <b>{g.univ}</b>
                      <span>
                        {g.dept} · {g.type}
                      </span>
                    </div>
                    <FitBadge fit={g.pred?.fit} chance={g.pred?.chance} />
                    <button type="button" className={styles.star} aria-pressed={liked(g)} aria-label="관심 대학" onClick={() => toggleLike(g)}>
                      {liked(g) ? "★" : "☆"}
                    </button>
                  </div>
                  <table className={styles.years}>
                    <thead>
                      <tr>
                        <th>연도</th>
                        <th>50% 컷</th>
                        <th>70% 컷</th>
                        <th>경쟁률</th>
                        <th>충원</th>
                        <th>출처</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((r, k) => (
                        <tr key={k}>
                          <td>{r.year || "—"}</td>
                          <td>{r.cut50 ?? "—"}</td>
                          <td>
                            <b>{r.cut70 ?? "—"}</b>
                            {r.scale === "5" && <small> (5등급)</small>}
                          </td>
                          <td>{r.rate ?? "—"}</td>
                          <td>{r.fill ?? "—"}</td>
                          <td>
                            <a href={result.sources[r.src - 1]?.url} target="_blank" rel="noreferrer">
                              [{r.src}]
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {g.pred && (
                    <div className={styles.predict}>
                      <span>
                        내년 예상 70% 컷 <b>{g.pred.est.toFixed(2)}</b>
                        {g.pred.trend !== null && g.pred.trend !== 0 && <em data-up={g.pred.trend > 0 || undefined}>{g.pred.trend > 0 ? `▼ 쉬워지는 중 +${g.pred.trend.toFixed(2)}` : `▲ 어려워지는 중 ${g.pred.trend.toFixed(2)}`}</em>}
                      </span>
                      <small>
                        {g.pred.gap >= 0 ? `예상 컷보다 ${g.pred.gap.toFixed(2)}등급 여유` : `예상 컷까지 ${Math.abs(g.pred.gap).toFixed(2)}등급 더`} · {g.pred.years}개년 · 폭 ±{g.pred.sd.toFixed(2)}
                      </small>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {result.tips.length > 0 && (
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <b>💡 지원 전략</b>
              </div>
              <ul className={styles.bullets}>
                {result.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          )}

          <section className={styles.sources}>
            <b>출처</b>
            <ol>
              {result.sources.map((s) => (
                <li key={s.n}>
                  <a href={s.url} target="_blank" rel="noreferrer">
                    [{s.n}] {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      {!result && !busy && (
        <section className={styles.how}>
          <b>이렇게 찾아 줘요</b>
          <ol>
            <li>대학 입학처가 올린 입시결과 PDF 원본을 해마다 찾아서 직접 읽어요 (+ 대학어디가 공개 자료 · 입시 기사)</li>
            <li>AI가 원본에 있는 숫자만 학과·연도별로 뽑아요: 50%·70% 컷 · 경쟁률 · 충원 (없으면 비워 둬요)</li>
            <li>3개년 가중 평균 + 추세로 내년 70% 컷을 예측하고, 50%→70% 간격으로 합격자 분포 폭을 잡아요</li>
            <li>내 평균(9등급제 환산)을 그 분포에 넣어 합격 가능성 % → 안정 · 적정 · 소신 · 상향</li>
            <li>☆ 누르면 관심 대학에 모여서 한눈에 비교돼요</li>
          </ol>
        </section>
      )}
    </div>
  );
}

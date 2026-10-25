"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { FIT_COLOR, FITS, predict, to9, type Fit, type Prediction, type Scores } from "@/lib/admission";
import type { Source, UnivRow } from "@/app/api/admission/route";
import type { InseoulRow } from "@/lib/server/inseoul";
import { FitBadge } from "./FitBadge";
import { InseoulList } from "./InseoulList";
import { UnivReport } from "./UnivReport";
import ipsi from "./ipsi.module.css";

const REGIONS = ["부산·경남", "서울", "경기·인천", "대구·경북", "대전·충청", "광주·전라", "강원", "제주"];
const FIELDS = ["사범", "인문", "사회", "상경", "공학", "자연", "의약", "간호", "예체능"];
const TYPES = ["학생부교과", "학생부종합", "지역인재", "논술"];
const QUICK = ["서울대", "연세대", "고려대", "성균관대", "한양대", "중앙대", "경희대", "건국대", "부산대", "부경대", "경북대", "부산교대"];
const STEPS = ["입학처 입시결과 PDF 찾는 중", "원본 PDF·공개 자료 읽는 중", "학과·연도별 50%·70% 컷 정리 중", "3개년 추세로 내년 컷 예측 중"];

type Result = { rows: UnivRow[]; summary: string; tips: string[]; sources: Source[]; my9: number | null };
export type Group = { key: string; univ: string; dept: string; type: string; rows: UnivRow[]; pred?: Prediction | null };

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


/**
 * 대학 찾기 (시안 v3 · 대입닷컴 통합검색): 남색 머리 카드 → 1·2·3단계(전형 · 대학 · 학과) → 세부 필터(지역 · 계열로 둘러보기).
 * 결과 카드: 예상 70% 컷 · 최근 컷 · 경쟁률 · 충원 + 5단계 판정 %, 누르면 예측 리포트(UnivReport).
 */
export function UnivFinder({ scores, average, onChange, onCalc }: { scores: Scores; average: number | null; onChange: (s: Scores) => void; onCalc: () => void }) {
  const [univ, setUniv] = useState("");
  const [dept, setDept] = useState("");
  const [region, setRegion] = useState("부산·경남");
  const [field, setField] = useState("사범");
  const [type, setType] = useState("학생부교과");
  const [filters, setFilters] = useState(false);
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [asked, setAsked] = useState("");
  const [report, setReport] = useState<string | null>(null);
  // 인서울 41개 대학이면 자료집에서 바로 (AI 기다림 없음) — 그다음 원하면 AI로 입학처 원본까지
  const [fast, setFast] = useState<{ rows: InseoulRow[]; source: string; asked: string } | null>(null);

  const avg = average ?? (manual && Number(manual) >= 1 && Number(manual) <= 5 ? Number(manual) : null);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 4500);
    return () => clearInterval(t);
  }, [busy]);

  async function search(by: "name" | "browse", name?: string, deep = false) {
    const u = name ?? univ;
    if (by === "name" && !u.trim() && !dept.trim()) return setError("2단계에 대학이나 3단계에 학과를 넣어요 (예: 부산대 · 컴퓨터)");
    if (by === "name" && !deep) {
      // 먼저 인서울 자료집 (바로)
      setError(null);
      setResult(null);
      try {
        const r = (await (await fetch("/api/admission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "inseoul", univ: u.trim(), dept: dept.trim(), type }) })).json()) as { ok: boolean; rows?: InseoulRow[]; source?: string };
        if (r.ok && r.rows?.length) {
          setFast({ rows: r.rows, source: r.source ?? "", asked: `${[u.trim(), dept.trim()].filter(Boolean).join(" ")} · ${type}` });
          return;
        }
      } catch {
        // 자료집 못 읽으면 AI로
      }
      setFast(null);
      if (!u.trim()) return setError(type === "학생부교과" || type === "학생부종합" ? "인서울 41개 대학에서 그 학과를 못 찾았어요. 2단계에 대학 이름을 넣으면 AI가 입학처 자료를 찾아요." : "학과만으로는 인서울 자료(교과 · 종합)에서만 찾아요. 2단계에 대학 이름을 넣어 주세요.");
    }
    if (deep) setFast(null);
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

  // 업체식 예측: 3개년 가중 평균 + 추세 → 내년 예상 70% 컷, 50→70 간격으로 폭 → 합격 가능성
  const my9 = avg ? to9(avg) : null; // 리포트 시나리오와 같은 환산 (서버 my9도 같은 식)
  const groups = (result ? groupRows(result.rows) : []).map((g) => ({ ...g, pred: avg ? predict(g.rows, g.rows[0].scale === "5" ? avg : my9!) : null }));
  if (avg) groups.sort((a, b) => (b.pred?.chance ?? -1) - (a.pred?.chance ?? -1));
  const counts = groups.reduce<Partial<Record<Fit, number>>>((m, g) => {
    const f = g.pred?.fit;
    if (f) m[f] = (m[f] ?? 0) + 1;
    return m;
  }, {});

  const liked = (g: Group) => scores.likes.some((l) => l.univ === g.univ && l.dept === g.dept && l.type === g.type);
  function toggleLike(g: Group) {
    const top = g.rows[0];
    const likes = liked(g) ? scores.likes.filter((l) => !(l.univ === g.univ && l.dept === g.dept && l.type === g.type)) : [...scores.likes, { univ: g.univ, dept: g.dept, type: g.type, cut70: top.scale === "5" ? undefined : (g.pred?.est ?? top.cut70 ?? top.cut50 ?? undefined), year: top.year }].slice(0, 30);
    onChange({ ...scores, likes });
  }
  const open = groups.find((g) => g.key === report);

  return (
    <>
      <section className={ipsi.navy}>
        <span className={ipsi.goldIc} aria-hidden="true">
          🎓
        </span>
        <div>
          <small>입학처 입시결과 · 모집단위별</small>
          <h2>대학 통합 검색</h2>
        </div>
        <p>대학 입학처가 올린 입시결과 PDF 원본을 찾아 읽어요. 아래 3단계를 채우고 검색을 눌러 보세요.</p>
      </section>

      <div className={ipsi.steps}>
        <label className={ipsi.field} data-select>
          <select value={type} onChange={(e) => setType(e.target.value)} aria-label="1단계 전형">
            {TYPES.map((t) => (
              <option key={t} value={t}>
                1단계: {t}
              </option>
            ))}
          </select>
        </label>
        <label className={ipsi.field}>
          <input value={univ} onChange={(e) => setUniv(e.target.value.slice(0, 30))} placeholder="2단계: 대학 (예: 부산대)" aria-label="2단계 대학" onKeyDown={(e) => e.key === "Enter" && search("name")} />
        </label>
        <div className={ipsi.wideRow}>
          <label className={ipsi.field}>
            <input value={dept} onChange={(e) => setDept(e.target.value.slice(0, 40))} placeholder="3단계: 학과 (예: 수학교육, 비워도 돼요)" aria-label="3단계 학과" onKeyDown={(e) => e.key === "Enter" && search("name")} />
          </label>
          <button type="button" className={ipsi.go} onClick={() => search("name")} disabled={busy}>
            검색
          </button>
        </div>
      </div>

      <div className={ipsi.quick}>
        {QUICK.map((q) => (
          <button key={q} type="button" onClick={() => (setUniv(q), search("name", q))} disabled={busy}>
            {q}
          </button>
        ))}
      </div>

      <button type="button" className={ipsi.filterTog} aria-expanded={filters} onClick={() => setFilters(!filters)}>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" d="M3 5h18l-7 8v6l-4-2v-4z" />
        </svg>
        지역 · 계열로 둘러보기
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" style={{ transform: filters ? "rotate(180deg)" : undefined }}>
          <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {filters && (
        <div className={ipsi.filters}>
          <div>
            <small>지역</small>
            <div className={ipsi.pills} role="radiogroup" aria-label="지역">
              {REGIONS.map((r) => (
                <button key={r} type="button" role="radio" aria-checked={region === r} onClick={() => setRegion(r)}>
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div>
            <small>계열</small>
            <div className={ipsi.pills} role="radiogroup" aria-label="계열">
              {FIELDS.map((f) => (
                <button key={f} type="button" role="radio" aria-checked={field === f} onClick={() => setField(f)}>
                  {f}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className={ipsi.ghost} onClick={() => search("browse")} disabled={busy}>
            {region} {field} · {type} 입결 보기
          </button>
        </div>
      )}

      {average === null && (
        <label className={ipsi.manual}>
          내 평균 등급 (5등급제)
          <input inputMode="decimal" value={manual} placeholder="1.86" onChange={(e) => setManual(e.target.value.replace(/[^\d.]/g, "").slice(0, 4))} />
          <small>넣으면 합격 가능성이 떠요</small>
        </label>
      )}

      {busy && (
        <div className={ipsi.working} aria-live="polite">
          <b>{asked}</b>
          <ol>
            {STEPS.map((s, i) => (
              <li key={s} data-on={i === step || undefined} data-done={i < step || undefined}>
                {s}
                {i === step ? "…" : ""}
              </li>
            ))}
          </ol>
          <small>입학처 원본 PDF까지 읽어서 30~40초쯤 걸려요</small>
        </div>
      )}

      {error && (
        <p className={ipsi.error} role="alert">
          {error}
        </p>
      )}

      {fast && !result && !busy && <InseoulList rows={fast.rows} source={fast.source} asked={fast.asked} avg={avg} scores={scores} onChange={onChange} onMore={univ.trim() ? () => search("name", undefined, true) : null} />}

      {result && (
        <>
          <section className={ipsi.sumHead}>
            <b>{asked}</b>
            <p>{result.summary}</p>
            {avg && (
              <div className={ipsi.counts}>
                <span>
                  내 성적 {avg} → 9등급제 약 <b className={ipsi.num}>{my9}</b>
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

          {groups.length === 0 ? (
            <p className={ipsi.error}>공개 자료에서 숫자를 못 찾았어요. 학과 이름이나 전형을 바꿔서 다시 찾아봐요.</p>
          ) : (
            <ul className={ipsi.cards}>
              {groups.map((g) => {
                const top = g.rows[0];
                return (
                  <li key={g.key} className={ipsi.card}>
                    <div className={ipsi.cardHead}>
                      <div>
                        <b>
                          {g.univ} {g.dept}
                        </b>
                        <span>
                          {g.type}
                          {top.scale === "5" ? " · 5등급제 입결" : ""}
                        </span>
                      </div>
                      <FitBadge fit={g.pred?.fit} chance={g.pred?.chance} />
                      <button type="button" className={ipsi.star} aria-pressed={liked(g)} aria-label="관심 대학" onClick={() => toggleLike(g)}>
                        {liked(g) ? "★" : "☆"}
                      </button>
                    </div>
                    <div className={`${ipsi.kv} ${ipsi.num}`}>
                      <div>
                        <small>예상 70%컷</small>
                        <b>{g.pred ? g.pred.est.toFixed(2) : "—"}</b>
                      </div>
                      <div>
                        <small>{top.year || "최근"} 70%컷</small>
                        <b>{top.cut70 ?? top.cut50 ?? "—"}</b>
                      </div>
                      <div>
                        <small>경쟁률</small>
                        <b>{top.rate ?? "—"}</b>
                      </div>
                      <div>
                        <small>충원</small>
                        <b>{top.fill ?? "—"}</b>
                      </div>
                    </div>
                    <button type="button" className={ipsi.open} onClick={() => setReport(g.key)}>
                      {g.rows.length}개년 예측 리포트 보기 <span aria-hidden="true">›</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {result.tips.length > 0 && (
            <section className={ipsi.tips}>
              <b>💡 지원 전략</b>
              <ul>
                {result.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          )}

          <section className={ipsi.sources}>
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

      {!result && !busy && !fast && (
        <section className={ipsi.how}>
          <b>이렇게 찾아 줘요</b>
          <ol>
            <li>인서울 41개 대학(교과 · 종합)은 2026 입결 + 5등급 환산 자료집에서 바로 보여 줘요. 학과만 넣어도 41개 대학 전체에서 찾아요</li>
            <li>그 밖의 대학은 입학처가 올린 입시결과 PDF 원본을 해마다 찾아서 직접 읽어요 (+ 대학어디가 공개 자료 · 입시 기사)</li>
            <li>원본에 있는 숫자만 학과 · 연도별로 뽑아요: 50% · 70% 컷 · 경쟁률 · 충원</li>
            <li>3개년 가중 평균 + 추세로 내년 70% 컷을 예측해요</li>
            <li>내 평균을 넣어 합격 가능성 % → 안정 · 적정 · 소신 · 도전 · 위험</li>
          </ol>
        </section>
      )}

      {!avg && (
        <section className={ipsi.cta}>
          <div className={ipsi.ctaRow}>
            <span className={ipsi.ring} aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M4 16a8 8 0 1 1 16 0M12 16l4-5" />
              </svg>
            </span>
            <div>
              <small>이 대학, 넣어 볼까요?</small>
              <h3>내 성적으로 합격 가능?</h3>
              <p>학기별 등급을 넣으면 대학마다 합격 가능성을 바로 계산해 줘요.</p>
            </div>
          </div>
          <button type="button" onClick={onCalc}>
            내 성적 넣으러 가기 →
          </button>
        </section>
      )}

      {open && <UnivReport group={open} avg={open.pred ? avg : null} sources={result?.sources ?? []} onClose={() => setReport(null)} />}
    </>
  );
}

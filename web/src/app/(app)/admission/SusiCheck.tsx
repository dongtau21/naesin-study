"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Scores } from "@/lib/admission";
import { hexPoints, SGB_CRIT_LINE, type SgbReport } from "@/lib/sgb";
import ipsi from "./ipsi.module.css";

const DREAMS = ["수학 선생님", "의사", "컴퓨터 공학자", "간호사", "경찰", "디자이너", "아직 모르겠어요"];
const STEPS = ["생기부 읽는 중", "교과 · 세특 · 창체 나눠 보는 중", "학업 · 진로 · 공동체 역량 매기는 중", "유형 · 리포트 쓰는 중"];
const LEVEL: Record<string, string> = { 추천: "#14B89A", 가능: "#2F8CFF", 비추천: "#8B95A1" };
/** Vercel 요청 한도(4.5MB) 안: 파일 합쳐 원본 3MB까지, 사진은 긴 변 1600px JPEG로 줄여 보냄 */
const MAX_RAW = 3_000_000;

type Upload = { name: string; mime: string; data: string; size: number };

const toBase64 = (blob: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] ?? "");
    r.onerror = rej;
    r.readAsDataURL(blob);
  });

async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b ?? file), "image/jpeg", 0.82));
}

/**
 * 생기부 리포트 (시안 v3 섹션 6: A 바이브온 생기부ON 중심 + B 진학사 학생부 AI 진단).
 * 생기부 PDF(나이스 출력) · 사진, 또는 활동을 적어서 → AI 리포트. 리포트만 내 계정에 저장 (파일은 안 남김).
 */
export function SusiCheck({ scores, average, onChange }: { scores: Scores; average: number | null; onChange: (s: Scores) => void }) {
  const saved = scores.profile?.report ?? null;
  const share = !!scores.profile?.share;
  const setShare = (on: boolean) => onChange({ ...scores, profile: { dream: scores.profile?.dream ?? "", acts: scores.profile?.acts ?? "", report: saved ?? undefined, share: on || undefined } });
  const [dream, setDream] = useState(scores.profile?.dream ?? "");
  const [acts, setActs] = useState(scores.profile?.acts ?? "");
  const [files, setFiles] = useState<Upload[]>([]);
  const [typing, setTyping] = useState(!!scores.profile?.acts);
  const [editing, setEditing] = useState(!saved);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const pick = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 6000);
    return () => clearInterval(t);
  }, [busy]);

  async function add(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    const next: Upload[] = [];
    for (const f of [...list].slice(0, 6)) {
      if (f.type === "application/pdf") {
        if (f.size > MAX_RAW) return setError("PDF가 3MB보다 커요. 나이스에서 '학교생활기록부' 부분만 다시 저장하거나 사진으로 올려요.");
        next.push({ name: f.name, mime: f.type, data: await toBase64(f), size: f.size });
      } else if (f.type.startsWith("image/")) {
        const b = await shrink(f);
        next.push({ name: f.name, mime: "image/jpeg", data: await toBase64(b), size: b.size });
      }
    }
    const all = [...files.filter((x) => x.mime !== "application/pdf" && !next.some((n) => n.mime === "application/pdf")), ...next].slice(0, 6);
    if (all.reduce((n, x) => n + x.size, 0) > MAX_RAW) return setError("파일이 합쳐서 3MB를 넘어요. 몇 장만 빼고 다시 올려요.");
    setFiles(all);
  }

  async function run() {
    if (!files.length && !acts.trim()) return setError("생기부 파일을 올리거나 활동을 적어요");
    onChange({ ...scores, profile: { dream: dream.trim(), acts: acts.trim(), report: saved ?? undefined, share: share || undefined } });
    setBusy(true);
    setStep(0);
    setError(null);
    try {
      const r = (await (await fetch("/api/admission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "sgb", dream, acts, average, files: files.map(({ mime, data }) => ({ mime, data })) }) })).json()) as { ok: boolean; report?: SgbReport; reason?: string };
      if (r.ok && r.report) {
        onChange({ ...scores, profile: { dream: dream.trim(), acts: acts.trim(), report: r.report, share: share || undefined } });
        setEditing(false);
        setFiles([]);
        window.scrollTo({ top: 0 });
      } else setError(r.reason === "quota" || r.reason === "rate" ? "오늘 AI를 너무 많이 썼어요. 잠시 뒤 다시 해요." : "AI가 생기부를 못 읽었어요. 다시 누르거나 사진으로 올려 봐요.");
    } catch {
      setError("인터넷이 끊겼거나 파일이 너무 커요. 다시 해 봐요.");
    }
    setBusy(false);
  }

  if (!editing && saved)
    return (
      <>
        <Friends />
        <Report r={saved} onRedo={() => setEditing(true)} share={share} onShare={setShare} />
      </>
    );

  return (
    <>
      <Friends />
      <section className={ipsi.jhCard} style={{ margin: "4px 16px 0" }}>
        <h2>생기부 AI 진단</h2>
        <p className={ipsi.jhLine}>생기부를 올리면 유형 · 육각형 역량 · 행동특성 · 학생부 AI 점수까지 리포트로 만들어요. 파일은 진단에만 쓰고 저장하지 않아요.</p>

        <button type="button" className={ipsi.drop} onClick={() => pick.current?.click()} disabled={busy}>
          <b>📄 생기부 PDF · 사진 올리기</b>
          <span>나이스 → 학교생활기록부 출력 PDF가 제일 정확해요 · 사진은 6장까지</span>
        </button>
        <input ref={pick} type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
        {files.length > 0 && (
          <ul className={ipsi.fileList}>
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`}>
                <span>{f.mime === "application/pdf" ? "📄" : "🖼️"}</span>
                {f.name}
                <small>{Math.round(f.size / 1000)}KB</small>
                <button type="button" aria-label={`${f.name} 빼기`} onClick={() => setFiles(files.filter((_, k) => k !== i))}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}

        <label className={ipsi.lab}>
          희망 진로
          <span className={ipsi.field}>
            <input value={dream} onChange={(e) => setDream(e.target.value.slice(0, 200))} placeholder="예: 수학 선생님 (모르면 비워도 돼요)" />
          </span>
        </label>
        <div className={ipsi.quick} style={{ margin: "8px 0 0" }}>
          {DREAMS.map((d) => (
            <button key={d} type="button" onClick={() => setDream(d)}>
              {d}
            </button>
          ))}
        </div>

        <button type="button" className={ipsi.linkBtn} aria-expanded={typing} onClick={() => setTyping(!typing)}>
          {typing ? "적은 활동 접기" : "파일 없이 활동을 적어서 할래요"}
        </button>
        {typing && (
          <textarea
            className={ipsi.area}
            value={acts}
            onChange={(e) => setActs(e.target.value.slice(0, 4000))}
            rows={6}
            placeholder={"예)\n동아리: 수학 탐구반, 피보나치 수열 발표\n세특: 통합과학 산화·환원 실험 보고서\n봉사: 지역아동센터 멘토링 20시간\n독서: 이상한 수학책"}
            aria-label="내 활동"
          />
        )}

        <button type="button" className={ipsi.violetBtn} onClick={run} disabled={busy}>
          {busy ? "진단하는 중…" : saved ? "다시 진단하기" : "AI 진단 시작"}
        </button>
        {saved && !busy && (
          <button type="button" className={ipsi.linkBtn} onClick={() => setEditing(false)}>
            지난 리포트 보기 ({saved.at})
          </button>
        )}
      </section>

      {busy && (
        <div className={ipsi.working} aria-live="polite">
          <b>생기부 리포트 만드는 중</b>
          <ol>
            {STEPS.map((s, i) => (
              <li key={s} data-on={i === step || undefined} data-done={i < step || undefined}>
                {s}
                {i === step ? "…" : ""}
              </li>
            ))}
          </ol>
          <small>생기부 전체를 읽어서 30초~1분쯤 걸려요</small>
        </div>
      )}
      {error && (
        <p className={ipsi.error} role="alert">
          {error}
        </p>
      )}
    </>
  );
}

type Friend = { id: string; name: string; report: SgbReport };

/** 친구들이 공개한 리포트 줄 (같은 학교 · 학년, 주인이 공개 켠 것만). 누르면 그 친구 리포트를 아래에서 올려 보여 준다. */
function Friends() {
  const [list, setList] = useState<Friend[]>([]);
  const [open, setOpen] = useState<Friend | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/sgb", { cache: "no-store" })
      .then((r) => r.json())
      .then((r: { ok?: boolean; friends?: Friend[] }) => live && r.ok && setList(r.friends ?? []))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);
  if (!list.length) return null;
  return (
    <>
      <section className={ipsi.friendRow} aria-label="친구 생기부 리포트">
        <small>친구 리포트</small>
        <div>
          {list.map((f) => (
            <button key={f.id} type="button" onClick={() => setOpen(f)}>
              <span aria-hidden="true">{f.name.slice(0, 1)}</span>
              {f.name}
              <em>{f.report.type.word}</em>
            </button>
          ))}
        </div>
      </section>
      {open && (
        <div className={ipsi.sheet} role="dialog" aria-modal="true" aria-label={`${open.name} 생기부 리포트`} onClick={() => setOpen(null)}>
          <div className={ipsi.sheetBody} style={{ padding: "0 0 28px" }} onClick={(e) => e.stopPropagation()}>
            <header className={ipsi.repHead} style={{ padding: "16px 14px 12px" }}>
              <h2>{open.name}의 생기부 리포트</h2>
              <button type="button" className={ipsi.iconBtn} aria-label="닫기" onClick={() => setOpen(null)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </header>
            <Report r={open.report} who={open.name} />
          </div>
        </div>
      )}
    </>
  );
}

/** 리포트: 위는 진학사 AI 진단 머리(일시 · 진로 · 반영 + AI 점수 게이지 + 역량 막대 + 피드백), 아래는 바이브온 생기부ON 순서 그대로. who = 친구 리포트(읽기만) */
function Report({ r, onRedo, who, share, onShare }: { r: SgbReport; onRedo?: () => void; who?: string; share?: boolean; onShare?: (on: boolean) => void }) {
  const arc = Math.max(0.02, r.ai / 1000);
  // 반원 게이지(진학사): 왼쪽 아래 → 위 → 오른쪽 아래, 점수만큼
  const end = (() => {
    const a = Math.PI * (1 - arc);
    return `${Math.round((60 + 48 * Math.cos(a)) * 10) / 10} ${Math.round((62 - 48 * Math.sin(a)) * 10) / 10}`;
  })();
  return (
    <>
      <section className={ipsi.jhCard} style={{ margin: "4px 16px 0" }}>
        <h2>{who ?? "내"} 학생부 AI 진단 리포트</h2>
        <div className={ipsi.meta}>
          <div>
            <small>진단 일시</small>
            {r.at}
            {onRedo && (
              <button type="button" onClick={onRedo}>
                다시 진단하기
              </button>
            )}
          </div>
          <div>
            <small>희망 진로</small>
            {r.dream || "아직 없음"}
          </div>
          <div>
            <small>반영</small>
            {r.from === "file" ? "생기부 파일" : "적은 활동"}
          </div>
        </div>
      </section>

      {onShare && (
        <label className={ipsi.shareRow}>
          <span>
            <b>친구에게 공개</b>
            <small>{share ? "같은 학교 · 학년 친구들이 이 리포트를 볼 수 있어요" : "켜면 같은 학교 · 학년 친구들만 볼 수 있어요 (생기부 파일은 안 보여요)"}</small>
          </span>
          <input type="checkbox" role="switch" checked={!!share} onChange={(e) => onShare(e.target.checked)} />
        </label>
      )}

      <section className={ipsi.aiRow}>
        <div className={ipsi.aiScore}>
          <svg viewBox="0 0 120 70" aria-hidden="true">
            <path d="M12 62 A48 48 0 0 1 108 62" fill="none" stroke="#E9E9E9" strokeWidth="9" strokeLinecap="round" />
            <path d={`M12 62 A48 48 0 0 1 ${end}`} fill="none" stroke="#8FB7F5" strokeWidth="9" strokeLinecap="round" />
          </svg>
          <strong className={ipsi.num}>{r.ai}점</strong>
          <small>1000점 만점 · 학생부 AI 점수</small>
        </div>
        <div className={ipsi.critBars}>
          {r.crit.map((c) => (
            <div key={c.name}>
              <span>{c.name}</span>
              <i aria-hidden="true">
                <i style={{ width: `${c.score}%` }} />
              </i>
              <b className={ipsi.num}>{c.score}</b>
            </div>
          ))}
        </div>
      </section>
      {r.feedback && (
        <section className={ipsi.feedback}>
          <b>💡 AI 피드백</b>
          <p>{r.feedback}</p>
        </section>
      )}

      <h3 className={ipsi.vbNum}>
        <i data-ring>1</i>학교생활기록부 유형
      </h3>
      <section className={ipsi.vbType}>
        <h4>
          {r.type.title} <em>{r.type.word}</em>
        </h4>
        {r.tags.length > 0 && <p className={ipsi.vbTags}>{r.tags.map((t) => `#${t}`).join(" ")}</p>}
        <svg viewBox="0 0 220 200" className={ipsi.hex} role="img" aria-label={`역량 육각형: ${r.radar.map((x) => `${x.name} ${x.score}`).join(", ")}`}>
          <g fill="none" stroke="#D9D6E8" strokeWidth="1">
            {[100, 66, 33].map((k) => (
              <polygon key={k} points={hexPoints([k, k, k, k, k, k], 110, 102, 70)} />
            ))}
          </g>
          <polygon points={hexPoints(r.radar.map((x) => Math.max(6, x.score)), 110, 102, 70)} fill="#C7B6FF" fillOpacity="0.55" stroke="#9A7BFF" strokeWidth="1.5" />
          {r.radar.map((x, i) => {
            const a = ((-90 + i * 60) * Math.PI) / 180;
            return (
              <text key={x.name} x={110 + 88 * Math.cos(a)} y={102 + 88 * Math.sin(a) + 4} fontSize="11" fill="#4E5968" textAnchor="middle">
                {x.name}
              </text>
            );
          })}
        </svg>
        <p className={ipsi.vbDesc}>{r.summary}</p>
      </section>

      {r.top.length > 0 && (
        <>
          <span className={ipsi.vbChip}>종합</span>
          <section className={ipsi.vbGray}>
            <h5>
              <em>{who ?? "내"}</em> 학교생활기록부 주요 역량
            </h5>
            <p>대학 · 전형과 상관없이, 생기부에서 가장 높게 평가될 역량 {r.top.length}가지예요.</p>
            <div className={ipsi.vbCards}>
              {r.top.map((t, i) => (
                <div key={t.name}>
                  <b>
                    {i + 1}. {t.name}
                  </b>
                  <p>{t.desc}</p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {r.fields.length > 0 && (
        <>
          <span className={ipsi.vbChip} data-mint>
            진로 기준
          </span>
          <section className={ipsi.vbGray} data-mint>
            <h5>어울리는 전공 계열</h5>
            <ol className={ipsi.vbFields}>
              {r.fields.map((f) => (
                <li key={f.name}>
                  <div>
                    <b>{f.name}</b>
                    <em className={ipsi.num}>{f.fit}%</em>
                  </div>
                  <i aria-hidden="true">
                    <i style={{ width: `${f.fit}%` }} />
                  </i>
                  <small>{f.why}</small>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      {r.quotes.length > 0 && (
        <>
          <h3 className={ipsi.vbNum}>
            <i>#2</i>행동특성 한 줄씩
          </h3>
          {r.quotes.map((q, i) => (
            <div key={i} className={ipsi.vbQuote}>
              <b>{q.tag}</b>
              <p>{q.text}</p>
            </div>
          ))}
        </>
      )}

      <h3 className={ipsi.vbNum}>
        <i>#3</i>역량별 평가
      </h3>
      <section className={ipsi.vbCrit}>
        {r.crit.map((c) => (
          <div key={c.name}>
            <span>{c.name}</span>
            <p>
              <b className={ipsi.num}>{c.score}점</b> · {c.note || SGB_CRIT_LINE[c.name as keyof typeof SGB_CRIT_LINE]}
            </p>
          </div>
        ))}
      </section>

      {(r.strengths.length > 0 || r.gaps.length > 0) && (
        <div className={ipsi.vbTwo}>
          <section>
            <b>👍 강점</b>
            <ul>
              {r.strengths.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
          <section data-warn>
            <b>🛠 보완할 점</b>
            <ul>
              {r.gaps.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {r.next.length > 0 && (
        <>
          <h3 className={ipsi.vbNum}>
            <i>#4</i>이번 학기 할 일
          </h3>
          <ul className={ipsi.vbChecks}>
            {r.next.map((t) => (
              <li key={t}>
                <label>
                  <input type="checkbox" />
                  <span>{t}</span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}

      {r.plans.length > 0 && (
        <>
          <h3 className={ipsi.vbNum}>
            <i>#5</i>유리한 전형
          </h3>
          <ul className={ipsi.vbPlans}>
            {r.plans.map((p) => (
              <li key={p.type}>
                <em style={{ "--c": LEVEL[p.level] ?? "#2F8CFF" } as CSSProperties}>{p.level}</em>
                <div>
                  <b>{p.type}</b>
                  <small>{p.why}</small>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {r.books.length > 0 && (
        <section className={ipsi.tips}>
          <b>📚 진로 추천 도서</b>
          <ul>
            {r.books.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

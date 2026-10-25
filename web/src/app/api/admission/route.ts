import { FITS, fitOf, jeongsiFit, to9, type Fit } from "@/lib/admission";
import { loadGroupKeys, loadMyKey } from "@/lib/server/aiKey";
import { generateJson, MODEL_MAIN, type MediaPart } from "@/lib/server/gemini";
import { INSEOUL_SOURCE, searchInseoul, type InseoulKind } from "@/lib/server/inseoul";
import { sgbReport } from "@/lib/server/sgb";
import { gradeAnswer, makeQuestions, sgbBrief } from "@/lib/server/interview";
import { makeTopics } from "@/lib/server/explore";
import { parseSgb } from "@/lib/sgb";
import { pageText, webSearch, type Hit } from "@/lib/server/search";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 120;

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

export type UnivRow = { univ: string; dept: string; type: string; year: string; cut50: number | null; cut70: number | null; scale: "9" | "5"; rate: string | null; fill: string | null; src: number; fit?: Fit; chance?: number; gap?: number };
export type Source = { n: number; title: string; url: string };

/** 여러 검색어를 한꺼번에 → 주소 겹친 건 하나로 */
async function searchMany(queries: string[], per = 6): Promise<Hit[]> {
  const all = (await Promise.all(queries.map((q) => webSearch(q, per)))).flat();
  const seen = new Set<string>();
  return all.filter((h) => {
    const k = h.url.replace(/[#?].*$/, "");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const isPdf = (h: Hit) => /\.pdf($|\?)|download|file/i.test(h.url) || /pdf/i.test(h.title);

/**
 * 검색 결과 + 위쪽 몇 페이지 본문 → AI한테 줄 자료 묶음.
 * 대학 입학처가 올린 입시결과 PDF(원본 숫자)를 먼저 읽고, focus(대학·학과 이름)가 나오는 쪽부터.
 */
async function sourcePack(found: Hit[], pages = 5, max = 6000, focus: string[] = []) {
  const hits = [...found.filter(isPdf), ...found.filter((h) => !isPdf(h))];
  const bodies = await Promise.all(hits.slice(0, pages).map((h) => pageText(h.url, max, focus)));
  const text = hits.map((h, i) => `[${i + 1}] ${h.title} (${h.url})\n요약: ${h.snippet}${bodies[i] ? `\n본문: ${bodies[i]}` : ""}`).join("\n\n");
  return { text: text.slice(0, 32000), sources: hits.map((h, i) => ({ n: i + 1, title: h.title, url: h.url })) };
}

const NO_MAKEUP = "자료에 없는 숫자는 절대 지어내지 마. 못 찾으면 비워 둬(null). 반말 말고 '~요' 체로 짧고 친근하게.";

/**
 * 입시 화면(/admission)의 AI 부분. 공개된 자료(대학 입학처 발표·대학어디가 공개 페이지·입시 기사)를 무료 검색으로 모아
 * 숫자는 자료에 있는 것만, 출처 번호와 함께. 내 성적과의 비교(안정·적정·소신·도전·위험)는 서버가 규칙으로 계산한다.
 *  univ    = 대학 찾기 (대학어디가·대입닷컴식: 학과별 50%·70% 컷, 여러 해, 합격 가능성)
 *  susi    = 수시 진단 (바이브온 생기부ON·학종경쟁력진단식: 계열 추천·역량 점수·보완점)
 *  sgb     = 생기부 리포트 (바이브온 생기부ON + 진학사 학생부 AI 진단식): 생기부 PDF·사진(또는 적은 활동) → 유형 · 육각형 · 역량 · 행동특성 · AI 점수
 *  inseoul = 인서울 41개 대학 2026 입결 + 5등급 환산 (자료집, AI 없이 바로)
 *  interview = 면접 예상 질문 (생기부 기반 · 대학 공통 · 전공 · 선배 기출) / interview_grade = AI 면접관 채점
 *  jeongsi = 정시 예측 (이대로·스카이트랙식: 모의고사 백분위로 대략 위치)
 */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.kind === "inseoul") {
    // 대학 찾기에서 먼저: 인서울이면 자료집에서 바로 (AI 기다릴 필요 없음). 교과·종합만 있음
    const type = str(b.type, 20);
    const kind: InseoulKind | null = type === "학생부교과" ? "교과" : type === "학생부종합" ? "종합" : null;
    if (type && !kind) return json({ ok: true, rows: [], source: INSEOUL_SOURCE });
    const rows = searchInseoul({ univ: str(b.univ, 30), dept: str(b.dept, 40), kind });
    return json({ ok: true, rows, source: INSEOUL_SOURCE });
  }
  const [key, moreKeys] = await Promise.all([loadMyKey(me.supabase, me.userId), loadGroupKeys(me.supabase)]);
  // 표 읽기·진단은 Gemini로 (빠른 공용 AI는 긴 자료에서 형식을 자주 틀림)
  const ai = { key: key ?? "", moreKeys, model: MODEL_MAIN, fallback: true, thinking: "low" as const };

  if (b.kind === "univ") {
    const univ = str(b.univ, 30);
    const dept = str(b.dept, 40);
    const region = str(b.region, 20);
    const field = str(b.field, 20);
    const type = str(b.type, 20) || "학생부교과";
    const avg5 = num(b.average, 1, 5);
    const my9 = avg5 ? to9(avg5) : null;
    const target = [univ, dept].filter(Boolean).join(" ") || [region, field].filter(Boolean).join(" ");
    if (!target) return json({ ok: false, reason: "invalid" });
    // 원본(입학처 PDF) 검색어 + 정리 글 검색어를 같이: 해마다 따로 찾아 3개년을 모은다
    const queries = univ
      ? [
          `${univ} 2025학년도 수시 입시결과 ${type} filetype:pdf`,
          `${univ} 2024학년도 수시 입시결과 ${type} filetype:pdf`,
          `${univ} 입학처 전형결과 ${type} 70% cut`,
          `${univ} ${dept} ${type} 입결 70% 컷`,
          `${univ} ${type} 입결 학과별 2025 2024 2023`,
        ]
      : [`${region} ${field} 학과 ${type} 입결 70% 컷 2025`, `${region} 대학 ${field} ${type} 입시결과 등급컷`, `${field} ${type} 입결 대학별 정리 ${region}`, `${region} 국립대 ${type} 입시결과 ${field} filetype:pdf`];
    const hits = await searchMany(queries);
    if (!hits.length) return json({ ok: false, reason: "nosearch" });
    const { text, sources } = await sourcePack(hits, 7, 5500, [univ, dept, dept.replace(/과$|학과$|학부$/, ""), type, field].filter(Boolean));
    const res = await generateJson<{ rows?: Omit<UnivRow, "fit" | "chance" | "gap">[]; summary?: string; tips?: string[] }>({
      ...ai,
      system: [
        "너는 한국 고등학생의 대학 입시 결과(입결)를 정리하는 도우미야. 아래 [번호] 검색 자료에서 대학·학과·전형·연도별 등급 컷을 표로 뽑아.",
        "rows: 학과 하나·연도 하나가 한 줄. cut50 = 50% 컷(또는 평균), cut70 = 70% 컷(등록자 70% 등급). 등급 숫자만(예 2.31). rate = 경쟁률(예 '8.2:1', 없으면 null). fill = 충원 합격 순위·충원율(예 '10' 또는 '120%', 없으면 null). scale = 그 숫자가 9등급제면 '9', 5등급제면 '5' (지금 나온 입결은 거의 9등급제). src = 그 숫자가 나온 자료 번호.",
        "[PDF n쪽]이 붙은 자료는 대학 입학처가 낸 입시결과 원본이야 — 블로그·기사보다 원본 숫자를 먼저 써. 원본 표는 보통 '모집단위 모집인원 경쟁률 충원순위 50%cut 70%cut' 순서로 붙어 있으니 열 순서를 보고 정확히 읽어.",
        "여러 해가 자료에 있으면 해마다 따로 줄을 만들어(3개년이면 3줄). 최대 40줄, 요청과 관련 있는 학과 위주. " + NO_MAKEUP,
        "summary: 2~3문장 요약(어느 정도 등급이면 되는지). tips: 지원 전략 조언 2~4개 (전형 특징, 수능 최저 있으면 말하기 등).",
      ].join("\n"),
      prompt: `요청: ${target} · 전형 ${type}${region && univ ? ` · 지역 ${region}` : ""}${field && univ ? ` · 계열 ${field}` : ""}\n\n검색 자료:\n${text}`,
      schema: {
        type: "OBJECT",
        properties: {
          rows: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: { univ: { type: "STRING" }, dept: { type: "STRING" }, type: { type: "STRING" }, year: { type: "STRING" }, cut50: { type: "NUMBER", nullable: true }, cut70: { type: "NUMBER", nullable: true }, scale: { type: "STRING" }, rate: { type: "STRING", nullable: true }, fill: { type: "STRING", nullable: true }, src: { type: "INTEGER" } },
              required: ["univ", "dept", "year", "src"],
            },
          },
          summary: { type: "STRING" },
          tips: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["rows", "summary"],
      },
    });
    if (!res.ok) return json({ ok: false, reason: res.reason });
    const rows: UnivRow[] = (res.data.rows ?? [])
      .filter((r) => r.univ && r.dept && sources[r.src - 1] && (num(r.cut70, 1, 9) || num(r.cut50, 1, 9)))
      .slice(0, 40)
      .map((r) => {
        const cut50 = num(r.cut50, 1, 9);
        const cut70 = num(r.cut70, 1, 9);
        const scale = r.scale === "5" ? "5" : "9";
        const row: UnivRow = { univ: str(r.univ, 30), dept: str(r.dept, 40), type: str(r.type, 30) || type, year: str(r.year, 10), cut50, cut70, scale, rate: r.rate ? str(r.rate, 20) : null, fill: r.fill ? str(r.fill, 20) : null, src: r.src };
        const cut = cut70 ?? cut50;
        if (cut && avg5) Object.assign(row, fitOf(scale === "5" ? avg5 : my9!, cut));
        return row;
      });
    return json({ ok: true, rows, summary: str(res.data.summary, 600), tips: (res.data.tips ?? []).map((t) => str(t, 200)).slice(0, 4), sources, my9 });
  }

  if (b.kind === "susi") {
    const dream = str(b.dream, 200);
    const acts = str(b.acts, 2000);
    const avg5 = num(b.average, 1, 5);
    if (!dream && !acts) return json({ ok: false, reason: "invalid" });
    const res = await generateJson<{ fields?: { name: string; fit: number; why: string }[]; scores?: { name: string; score: number; note: string }[]; strengths?: string[]; gaps?: string[]; next?: string[]; books?: string[]; plans?: { type: string; level: string; why: string }[]; summary?: string }>({
      ...ai,
      system: [
        "너는 한국 고등학교 1학년의 수시(학생부종합·교과) 준비를 돕는 진로·입시 컨설턴트야. 학생이 적은 진로 희망·활동(동아리·세특·봉사·독서·수상 등)과 내신을 보고 진단해.",
        "fields: 어울리는 전공 계열/학과 3~5개, fit(0~100)과 이유. scores: 학업역량·진로역량·공동체역량 3개, 0~100 점수와 한 줄 근거(활동이 적으면 점수도 낮게, 솔직하게).",
        "strengths: 강점 2~4개. gaps: 보완할 점 2~4개. next: 이번 학기 바로 할 수 있는 구체 행동 4~6개 (세특 탐구 주제 예시 포함). books: 진로 관련 추천 도서 3개 (실제 있는 책만, '제목 - 저자').",
        "plans: 유리한 전형 2~3개 {type(학생부교과/학생부종합/논술/정시 등), level(추천/가능/비추천), why}. 2028 대입(5등급제·통합형 수능)을 고려해. summary: 2~3문장 총평.",
        "학생 기분을 살리되 거짓 칭찬은 하지 마. 반말 말고 '~요' 체.",
      ].join("\n"),
      prompt: `진로 희망: ${dream || "(아직 없음)"}\n내 활동:\n${acts || "(아직 적은 게 없음)"}\n내신 평균(5등급제): ${avg5 ?? "모름"}`,
      schema: {
        type: "OBJECT",
        properties: {
          fields: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, fit: { type: "NUMBER" }, why: { type: "STRING" } }, required: ["name", "fit", "why"] } },
          scores: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, score: { type: "NUMBER" }, note: { type: "STRING" } }, required: ["name", "score", "note"] } },
          strengths: { type: "ARRAY", items: { type: "STRING" } },
          gaps: { type: "ARRAY", items: { type: "STRING" } },
          next: { type: "ARRAY", items: { type: "STRING" } },
          books: { type: "ARRAY", items: { type: "STRING" } },
          plans: { type: "ARRAY", items: { type: "OBJECT", properties: { type: { type: "STRING" }, level: { type: "STRING" }, why: { type: "STRING" } }, required: ["type", "level", "why"] } },
          summary: { type: "STRING" },
        },
        required: ["fields", "scores", "summary"],
      },
    });
    if (!res.ok) return json({ ok: false, reason: res.reason });
    const d = res.data;
    const clip = (xs: string[] | undefined, n: number) => (xs ?? []).map((x) => str(x, 240)).filter(Boolean).slice(0, n);
    return json({
      ok: true,
      fields: (d.fields ?? []).slice(0, 5).map((f) => ({ name: str(f.name, 40), fit: Math.round(Math.max(0, Math.min(100, f.fit))), why: str(f.why, 240) })),
      scores: (d.scores ?? []).slice(0, 3).map((s) => ({ name: str(s.name, 20), score: Math.round(Math.max(0, Math.min(100, s.score))), note: str(s.note, 200) })),
      strengths: clip(d.strengths, 4),
      gaps: clip(d.gaps, 4),
      next: clip(d.next, 6),
      books: clip(d.books, 3),
      plans: (d.plans ?? []).slice(0, 3).map((p) => ({ type: str(p.type, 20), level: str(p.level, 10), why: str(p.why, 200) })),
      summary: str(d.summary, 500),
    });
  }

  if (b.kind === "sgb") {
    const dream = str(b.dream, 200);
    const acts = str(b.acts, 4000);
    const avg5 = num(b.average, 1, 5);
    // 생기부 파일: PDF 하나 또는 사진 최대 6장 (base64, 합쳐 4MB 안 — Vercel 요청 한도). 파일은 AI에게만 보내고 저장하지 않는다.
    const OK = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
    const files = (Array.isArray(b.files) ? (b.files as { mime?: unknown; data?: unknown }[]) : [])
      .filter((f) => typeof f?.mime === "string" && OK.includes(f.mime) && typeof f.data === "string" && f.data.length < 5_500_000)
      .slice(0, 6);
    const parts: MediaPart[] = files.map((f) => ({ inline: { mime: f.mime as string, base64: f.data as string } }));
    if (!parts.length && !acts && !dream) return json({ ok: false, reason: "invalid" });
    const res = await sgbReport(ai, { dream, acts, avg5, parts, pdf: parts.length === 1 && files[0].mime === "application/pdf" });
    return res.ok ? json({ ok: true, report: res.report }) : json({ ok: false, reason: res.reason });
  }

  if (b.kind === "explore") {
    const res = await makeTopics(ai, { from: str(b.from, 20), seed: str(b.seed, 500), subject: str(b.subject, 20), mode: b.mode === "wide" ? "wide" : "deep", dream: str(b.dream, 200), method: str(b.method, 10) });
    return res.ok ? json({ ok: true, topics: res.topics }) : json({ ok: false, reason: res.reason });
  }

  if (b.kind === "interview") {
    const report = parseSgb(b.report);
    const res = await makeQuestions(ai, { target: str(b.target, 60), report, acts: str(b.acts, 2000), dream: str(b.dream, 200), withSeniors: b.seniors === true });
    return res.ok ? json({ ok: true, qs: res.qs }) : json({ ok: false, reason: res.reason });
  }

  if (b.kind === "interview_grade") {
    const answer = str(b.answer, 3000);
    const q = str(b.q, 300);
    if (!answer || !q) return json({ ok: false, reason: "invalid" });
    const res = await gradeAnswer(ai, { target: str(b.target, 60), q, why: str(b.why, 200), answer, seconds: num(b.seconds, 0, 600) ?? 0, fillers: num(b.fillers, 0, 200) ?? 0, brief: sgbBrief(parseSgb(b.report), str(b.acts, 1200)) });
    return res.ok ? json({ ok: true, grade: res.grade }) : json({ ok: false, reason: res.reason });
  }

  if (b.kind === "jeongsi") {
    const pct = (k: string) => num((b.scores as Record<string, unknown> | undefined)?.[k], 0, 100);
    const ko = pct("korean");
    const ma = pct("math");
    const t1 = pct("tam1");
    const t2 = pct("tam2");
    const en = num((b.scores as Record<string, unknown> | undefined)?.english, 1, 9);
    const field = str(b.field, 20) || "인문";
    const region = str(b.region, 20);
    const list = [ko, ma, t1, t2].filter((x): x is number => x !== null);
    if (list.length < 2) return json({ ok: false, reason: "invalid" });
    const tam = t1 !== null && t2 !== null ? (t1 + t2) / 2 : (t1 ?? t2);
    const avg = Math.round((([ko, ma, tam].filter((x): x is number => x !== null).reduce((a, x) => a + x, 0) / [ko, ma, tam].filter((x) => x !== null).length) * 10)) / 10;
    const hits = await searchMany([`정시 백분위 ${Math.round(avg)} 대학 ${field} 배치`, `국수탐 백분위 평균 ${Math.round(avg)} 갈 수 있는 대학 ${region}`, `정시 ${field} 대학별 백분위 70% 컷 2025 ${region}`]);
    const { text, sources } = hits.length ? await sourcePack(hits, 4) : { text: "(검색 결과 없음)", sources: [] as Source[] };
    const res = await generateJson<{ rows?: { univ: string; dept: string; gun?: string | null; cut: number | null; fit: string; src: number | null }[]; summary?: string; tips?: string[] }>({
      ...ai,
      system: [
        "너는 한국 고등학생의 정시(수능) 지원 가능 대학을 대략 알려 주는 도우미야. 학생 모의고사 백분위와 아래 [번호] 검색 자료를 보고 정리해.",
        "rows: 자료에 나온 대학·학과(또는 학과군)와 그 백분위 컷(cut, 자료에 있을 때만 숫자), gun(모집군 가/나/다 — 자료에 있을 때만, 없으면 null), fit(안정/적정/소신/도전/위험 — 학생 평균 백분위와 컷 비교), src(자료 번호, 자료 없으면 null). 최대 15줄.",
        "고1·고2 모의고사는 실제 수능과 다르고 대학마다 반영 비율·영어 등급 점수가 달라 참고용이라는 걸 summary에 한 번 말해. tips: 올리면 좋은 과목 등 조언 2~4개. " + NO_MAKEUP,
      ].join("\n"),
      prompt: `계열 ${field}${region ? ` · 지역 ${region}` : ""}\n백분위: 국어 ${ko ?? "-"} · 수학 ${ma ?? "-"} · 탐구1 ${t1 ?? "-"} · 탐구2 ${t2 ?? "-"} (국수탐 평균 ${avg}) · 영어 ${en ?? "-"}등급\n\n검색 자료:\n${text}`,
      schema: {
        type: "OBJECT",
        properties: {
          rows: { type: "ARRAY", items: { type: "OBJECT", properties: { univ: { type: "STRING" }, dept: { type: "STRING" }, gun: { type: "STRING", nullable: true }, cut: { type: "NUMBER", nullable: true }, fit: { type: "STRING" }, src: { type: "INTEGER", nullable: true } }, required: ["univ", "dept", "fit"] } },
          summary: { type: "STRING" },
          tips: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["rows", "summary"],
      },
    });
    if (!res.ok) return json({ ok: false, reason: res.reason });
    return json({
      ok: true,
      avg,
      // 컷이 있으면 판정·가능성·칸은 앱이 규칙으로 (AI 판정은 컷이 없을 때만)
      rows: (res.data.rows ?? []).slice(0, 15).map((r) => {
        const cut = num(r.cut, 0, 100);
        const gun = typeof r.gun === "string" && ["가", "나", "다"].includes(r.gun.replace("군", "").trim()) ? r.gun.replace("군", "").trim() : null;
        const rule = cut !== null ? jeongsiFit(avg, cut) : null;
        return { univ: str(r.univ, 30), dept: str(r.dept, 40), gun, cut, fit: rule?.fit ?? ((FITS as readonly string[]).includes(r.fit) ? r.fit : "소신"), chance: rule?.chance ?? null, kan: rule?.kan ?? null, src: r.src && sources[r.src - 1] ? r.src : null };
      }),
      summary: str(res.data.summary, 500),
      tips: (res.data.tips ?? []).map((t) => str(t, 200)).slice(0, 4),
      sources,
    });
  }

  return json({ ok: false, reason: "invalid" }, 400);
}

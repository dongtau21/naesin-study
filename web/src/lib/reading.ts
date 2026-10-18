// Pure decisions for reading materials in chunks. Server code calls these; tests pin them.

export const PHOTO_CHUNK = 4;
export const PDF_CHUNK = 10;

type ChunkState = { mime: string; progress: number; total: number; range_from: number | null; range_to: number | null };

/** The next unit range to read (photo numbers or PDF pages), or null when finished. */
export function nextChunk(m: ChunkState): { from: number; to: number } | null {
  if (m.total > 0 && m.progress >= m.total) return null;
  if (m.mime === "application/pdf") {
    const first = m.range_from ?? 1;
    const from = first + m.progress;
    const last = m.range_to ?? first + m.total - 1;
    if (from > last) return null;
    return { from, to: Math.min(from + PDF_CHUNK - 1, last) };
  }
  const from = m.progress + 1;
  if (from > m.total) return null;
  return { from, to: Math.min(from + PHOTO_CHUNK - 1, m.total) };
}

export type Concept = { name: string; summary: string; evidence: string; page: number | null; photo: number | null };

/** Keep only concepts AI tied to evidence inside this chunk; one per name. */
export function cleanConcepts(raw: unknown, bounds: { kind: "page" | "photo"; from: number; to: number }): Concept[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Concept[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const name = typeof r.name === "string" ? r.name.trim().slice(0, 80) : "";
    const evidence = typeof r.evidence === "string" ? r.evidence.trim().slice(0, 120) : "";
    const where = bounds.kind === "page" ? r.page : r.photo;
    if (!name || !evidence || typeof where !== "number" || where < bounds.from || where > bounds.to) continue;
    if (seen.has(name)) continue;
    seen.add(name);
    const summary = typeof r.summary === "string" ? r.summary.trim().slice(0, 600) : "";
    out.push({
      name,
      summary,
      evidence,
      page: bounds.kind === "page" ? Math.round(where) : null,
      photo: bounds.kind === "photo" ? Math.round(where) : null,
    });
  }
  return out;
}

/** Words that carry meaning (2+ letters, Korean/English/numbers), without spaces or common endings. */
function terms(s: string): string[] {
  return (s.match(/[가-힣A-Za-z0-9]{2,}/g) ?? [])
    .map((w) => w.replace(/(은|는|이|가|을|를|의|에|에서|으로|로|와|과|하는|하고|한다|된다|이다|있다|에게|까지|부터)$/, ""))
    .filter((w) => w.length >= 2);
}

const squash = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/**
 * Is this concept really in the textbook text? (환각 방지: the AI must not turn a table caption, broken layout
 * or its own guess into a "concept"). The name must appear in the pages (or most of its words must), and most
 * of the summary's words must be found there too. Only used when the pages carry real text.
 */
export function groundedIn(c: Pick<Concept, "name" | "summary">, pagesText: string): boolean {
  const hay = squash(pagesText);
  const has = (w: string) => hay.includes(w.toLowerCase());
  const nameWords = terms(c.name);
  const nameOk = has(squash(c.name)) || (nameWords.length > 0 && nameWords.filter(has).length / nameWords.length >= 0.6);
  const sum = terms(c.summary);
  const sumOk = sum.length === 0 || sum.filter(has).length / sum.length >= 0.5;
  return nameOk && sumOk;
}

export type Trend = { questions: number; essay: number; fromTextbook: number; concepts: Record<string, number> };
type Question = { type: "choice" | "essay"; concept: string; from_textbook: boolean };

/** Add one chunk's past-exam questions to the running totals. */
export function mergeTrend(prev: Trend | null, questions: unknown): Trend {
  const t: Trend = prev ? { ...prev, concepts: { ...prev.concepts } } : { questions: 0, essay: 0, fromTextbook: 0, concepts: {} };
  if (!Array.isArray(questions)) return t;
  for (const q of questions as Partial<Question>[]) {
    if (!q || (q.type !== "choice" && q.type !== "essay")) continue;
    t.questions += 1;
    if (q.type === "essay") t.essay += 1;
    if (q.from_textbook === true) t.fromTextbook += 1;
    const c = typeof q.concept === "string" ? q.concept.trim().slice(0, 40) : "";
    if (c) t.concepts[c] = (t.concepts[c] ?? 0) + 1;
  }
  return t;
}

/** "교과서 80~132쪽" / "p.12-40" → page range; null if absent or backwards. */
export function parsePageRange(text: string): { from: number; to: number } | null {
  const m = text.match(/(?:p\.?\s*)?(\d{1,4})\s*[~\-–]\s*(\d{1,4})\s*(?:쪽|p|페이지)?/i);
  if (!m || !/(쪽|p|페이지)/i.test(text)) return null;
  const from = Number(m[1]);
  const to = Number(m[2]);
  return from >= 1 && to >= from ? { from, to } : null;
}

/** Rough page count for simple PDFs (counts "/Type /Page" objects); 0 if unsure. */
export function pageCountGuess(bytes: Uint8Array): number {
  const text = new TextDecoder("latin1").decode(bytes);
  return (text.match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
}

// ── Gemini response schemas ──────────────────────────────────────────────────

const CONCEPT = (where: "page" | "photo") => ({
  type: "OBJECT",
  properties: {
    name: { type: "STRING", description: "개념 이름 (짧게)" },
    summary: { type: "STRING", description: "학생이 외울 핵심 설명, 3문장 이내" },
    evidence: { type: "STRING", description: where === "page" ? "근거 위치, 예: 82쪽 3번째 문단" : "근거 위치, 예: 사진 2 왼쪽 위" },
    [where]: { type: "INTEGER" },
  },
  required: ["name", "summary", "evidence", where],
});

const QUESTION = {
  type: "OBJECT",
  properties: {
    type: { type: "STRING", enum: ["choice", "essay"] },
    concept: { type: "STRING" },
    from_textbook: { type: "BOOLEAN" },
  },
  required: ["type", "concept", "from_textbook"],
};

export const PHOTO_SCHEMA = {
  type: "OBJECT",
  properties: {
    photos: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { number: { type: "INTEGER" }, readable: { type: "BOOLEAN" }, reason: { type: "STRING" } },
        required: ["number", "readable"],
      },
    },
    concepts: { type: "ARRAY", items: CONCEPT("photo") },
    questions: { type: "ARRAY", items: QUESTION },
  },
  required: ["photos", "concepts"],
};

export const PDF_SCHEMA = {
  type: "OBJECT",
  properties: {
    page_count: { type: "INTEGER" },
    unreadable_pages: { type: "ARRAY", items: { type: "INTEGER" } },
    concepts: { type: "ARRAY", items: CONCEPT("page") },
    questions: { type: "ARRAY", items: QUESTION },
  },
  required: ["page_count", "concepts"],
};

export function readingPrompt(kind: string, subjectName: string | null, unit: "page" | "photo", from: number, to: number) {
  const where = unit === "page" ? `PDF의 ${from}~${to}쪽만` : `사진 ${from}~${to}번 (첫 사진이 ${from}번)`;
  const base = `${where} 읽어. 과목: ${subjectName ?? "알아서 판단"}.`;
  switch (kind) {
    case "past_exam":
      return `${base} 기출 시험지야. 문제마다 questions에 유형(객관식 choice/서술형 essay), 묻는 개념, 교과서 본문에서 나왔는지 적어. 시험에 나온 핵심 개념은 concepts로.`;
    case "notice":
      return `${base} 시험 범위표나 공지야. 과목별 범위와 날짜를 concepts로 하나씩 적어 (name=과목, summary=범위·날짜 그대로).`;
    default:
      return `${base} 내신 시험에 나올 핵심 개념을 concepts로 뽑아. 교과서·필기에 실제로 있는 것만, 지어내지 마.`;
  }
}

export const READING_SYSTEM = `너는 한국 고등학생의 내신 공부 자료를 읽는 도우미야.
- 근거(쪽 번호나 사진 번호와 위치)를 반드시 적어. 근거를 댈 수 없는 내용은 빼.
- 사진이 흐리거나 잘려서 못 읽으면 그 사진의 readable을 false로 하고 reason에 짧게 이유를 적어.
- 한국어로, 학생이 외우기 좋게 짧게.`;

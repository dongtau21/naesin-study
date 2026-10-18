import type { SupabaseClient } from "@supabase/supabase-js";
import type { ConceptCard } from "@/lib/lesson";
import { chunkPath, PAGES_PER_CHUNK, pagesBlock, pageTexts, textRich } from "./pdf";
import { poolJson } from "./pool";

type Me = { supabase: SupabaseClient; userId: string };
type Row = { id: string; name: string; summary: string; evidence: string; page: number | null; material_id: string; lesson?: unknown };

const SYSTEM = `너는 한국 고등학생에게 내신 개념을 처음 가르치는 과외 선생님이야. 교과서 원문에 있는 내용으로만 설명해. 지어내지 마.
- core: 이 개념이 무엇인지 2~3문장. 쉬운 말로, 시험에 나오는 핵심이 빠지지 않게.
- quote: 교과서 원문에서 이 개념을 가장 잘 보여주는 한 문장을 그대로 (원문이 없으면 빈 문자열).
- example: 이해를 돕는 예시나 비유 1~2문장.
- remember: 시험 전에 외울 키워드 2~4개 (짧게).`;
const SCHEMA = {
  type: "object",
  properties: { core: { type: "string" }, quote: { type: "string" }, example: { type: "string" }, remember: { type: "array", items: { type: "string" } } },
  required: ["core", "example", "remember"],
};

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function clean(raw: unknown): Omit<ConceptCard, "concept_id" | "name"> | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const core = text(r.core, 400);
  if (!core) return null;
  const remember = (Array.isArray(r.remember) ? r.remember : []).map((k) => text(k, 30)).filter(Boolean).slice(0, 4);
  return { core, quote: text(r.quote, 200), example: text(r.example, 300), remember };
}

/** The textbook text around a concept's page (digital PDFs only), so the card is grounded in the real book. */
async function pageText(me: Me, c: Row): Promise<string | null> {
  if (typeof c.page !== "number") return null;
  const { data: m } = await me.supabase.from("materials").select("id, owner_id, mime, range_from, chunk_count").eq("id", c.material_id).maybeSingle();
  if (!m || m.mime !== "application/pdf") return null;
  const first = (m.range_from as number | null) ?? 1;
  const k = Math.floor((c.page - first) / PAGES_PER_CHUNK) + 1;
  if (k < 1 || k > (m.chunk_count as number)) return null;
  const { data } = await me.supabase.storage.from("materials").download(chunkPath(m.owner_id as string, m.id as string, k));
  if (!data) return null;
  const texts = await pageTexts(new Uint8Array(await data.arrayBuffer()));
  if (!texts || !textRich(texts)) return null;
  // the concept's page and its neighbours
  const at = c.page - (first + (k - 1) * PAGES_PER_CHUNK);
  const from = Math.max(0, at - 1);
  return pagesBlock(texts.slice(from, at + 2), first + (k - 1) * PAGES_PER_CHUNK + from);
}

/**
 * 개념 설명 카드 for these concepts, in order. Saved cards are reused; missing ones are made now by the free AI
 * (in parallel) and saved for everyone. If the AI can't, the card falls back to the concept's own summary.
 */
export async function conceptCards(me: Me, ids: string[]): Promise<ConceptCard[]> {
  if (!ids.length) return [];
  const withLesson = await me.supabase.from("concepts").select("id, name, summary, evidence, page, material_id, lesson").in("id", ids);
  // before migration 0017 there is no lesson column: make cards without saving them
  const rows = ((withLesson.error
    ? (await me.supabase.from("concepts").select("id, name, summary, evidence, page, material_id").in("id", ids)).data
    : withLesson.data) ?? []) as Row[];
  const canSave = !withLesson.error;
  const byId = new Map(rows.map((r) => [r.id, r]));

  const cards = await Promise.all(
    ids.map(async (id): Promise<ConceptCard | null> => {
      const c = byId.get(id);
      if (!c) return null;
      const saved = clean(c.lesson);
      if (saved) return { concept_id: c.id, name: c.name, ...saved };
      const source = await pageText(me, c).catch(() => null);
      const made = await poolJson({
        kind: "material",
        system: SYSTEM,
        prompt: `개념: ${c.name}\n요약: ${c.summary}\n근거: ${c.evidence}${source ? `\n\n교과서 원문:\n${source}` : ""}`,
        schema: SCHEMA,
        timeoutMs: 15_000,
        budgetMs: 20_000,
      });
      const card = clean(made?.data);
      if (card && canSave) await me.supabase.rpc("save_concept_lesson", { cid: c.id, body: card });
      return { concept_id: c.id, name: c.name, ...(card ?? { core: c.summary, quote: "", example: "", remember: [] }) };
    }),
  );
  return cards.filter((c): c is ConceptCard => !!c);
}

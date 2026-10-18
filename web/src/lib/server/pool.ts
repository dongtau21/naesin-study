// The app's shared free AIs. Keys live in the server's environment (the admin's), never the students'.
// They take text-only work so Gemini's limits are kept for what only Gemini can do (PDF pages, photos, handwriting).
// Models were tried on a Korean 내신 question task on 2026-10-19 (speed, valid JSON, correct answers).

export type PoolKind =
  /** a student's own words (buddy chat, hints, schedule): only services that don't train on prompts */
  | "chat"
  /** textbook/workbook text (finding concepts, making and checking questions): any good model */
  | "material";

type Model = { id: string; provider: string; url: string; key: string | undefined; model: string; kinds: PoolKind[] };

function models(): Model[] {
  const cf = process.env.CLOUDFLARE_ACCOUNT_ID;
  const groq = { provider: "groq", url: "https://api.groq.com/openai/v1/chat/completions", key: process.env.GROQ_API_KEY };
  const openrouter = { provider: "openrouter", url: "https://openrouter.ai/api/v1/chat/completions", key: process.env.OPENROUTER_API_KEY };
  const nvidia = { provider: "nvidia", url: "https://integrate.api.nvidia.com/v1/chat/completions", key: process.env.NVIDIA_API_KEY };
  const cloudflare = { provider: "cloudflare", url: `https://api.cloudflare.com/client/v4/accounts/${cf}/ai/v1/chat/completions`, key: cf ? process.env.CLOUDFLARE_API_TOKEN : undefined };
  const github = { provider: "github", url: "https://models.github.ai/inference/chat/completions", key: process.env.GITHUB_MODELS_TOKEN };
  return [
    { ...groq, id: "groq-qwen", model: "qwen/qwen3.8-27b", kinds: ["chat", "material"] }, // 0.8s, accurate
    { ...groq, id: "groq-oss", model: "openai/gpt-oss-120b", kinds: ["chat", "material"] }, // 1.6s, accurate
    // free OpenRouter models may keep prompts: textbook text only, never a student's own words
    { ...openrouter, id: "or-nemotron", model: "nvidia/nemotron-3-ultra-550b-a55b:free", kinds: ["material"] }, // 5s, accurate
    { ...github, id: "gh-gpt", model: "openai/gpt-4.1-mini", kinds: ["chat", "material"] }, // not reachable from the dev machine; tried in turn
    { ...nvidia, id: "nv-nemotron", model: "nvidia/nemotron-3-super-120b-a12b", kinds: ["chat", "material"] }, // 16s, accurate
    { ...cloudflare, id: "cf-llama", model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", kinds: ["chat", "material"] }, // 6s, a slip now and then
  ].filter((m): m is Model => !!m.key) as Model[];
}

export function poolReady(kind: PoolKind = "material"): boolean {
  return models().some((m) => m.kinds.includes(kind));
}

/**
 * Ask the shared AIs in turn for JSON matching `schema`. `avoid` skips one model (a checker must not be the maker).
 * Null when none is set up or none answered (limit, timeout, bad JSON) — the caller then asks Gemini.
 */
export async function poolJson<T>(opts: {
  kind: PoolKind;
  system: string;
  prompt: string;
  schema: unknown;
  avoid?: string;
  timeoutMs?: number;
  /** stop trying further models after this long in total (the request has its own limit) */
  budgetMs?: number;
}): Promise<{ data: T; by: string } | null> {
  const end = Date.now() + (opts.budgetMs ?? 60_000);
  for (const m of models()) {
    if (!m.kinds.includes(opts.kind) || m.id === opts.avoid) continue;
    const left = end - Date.now();
    if (left < 5_000) break;
    try {
      const res = await fetch(m.url, {
        method: "POST",
        headers: { authorization: `Bearer ${m.key}`, "content-type": "application/json" },
        body: JSON.stringify({
          model: m.model,
          messages: [
            { role: "system", content: `${opts.system}\n\n답은 한국어로, 아래 JSON 스키마에 맞는 JSON 하나만 써.\n${JSON.stringify(opts.schema)}` },
            { role: "user", content: opts.prompt },
          ],
          response_format: { type: "json_object" },
          temperature: 0.5,
        }),
        signal: AbortSignal.timeout(Math.min(opts.timeoutMs ?? 40_000, left)),
      });
      if (!res.ok) continue; // limit hit or model busy: next one
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = body.choices?.[0]?.message?.content;
      if (!text) continue;
      return { data: JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")) as T, by: m.id };
    } catch {
      // timeout or bad JSON: next one
    }
  }
  return null;
}

export type Health = { id: string; label: string; state: "ok" | "limit" | "error"; ms: number; note?: string };

/** 관리자 패널: one tiny question to every shared model, side by side (keys never leave the server). */
export async function pingPool(): Promise<Health[]> {
  return Promise.all(
    models().map(async (m) => {
      const t0 = Date.now();
      try {
        const res = await fetch(m.url, {
          method: "POST",
          headers: { authorization: `Bearer ${m.key}`, "content-type": "application/json" },
          body: JSON.stringify({ model: m.model, messages: [{ role: "user", content: "한 단어로 답해: 광합성이 일어나는 세포 소기관?" }], max_tokens: 400 }),
          signal: AbortSignal.timeout(25_000),
        });
        const ms = Date.now() - t0;
        const label = `${m.provider} · ${m.model}`;
        if (res.status === 429) return { id: m.id, label, state: "limit" as const, ms };
        if (!res.ok) return { id: m.id, label, state: "error" as const, ms, note: `HTTP ${res.status}` };
        const body = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
        const text = body?.choices?.[0]?.message?.content;
        return text ? { id: m.id, label, state: "ok" as const, ms, note: text.trim().slice(0, 20) } : { id: m.id, label, state: "error" as const, ms, note: "빈 답" };
      } catch {
        return { id: m.id, label: `${m.provider} · ${m.model}`, state: "error" as const, ms: Date.now() - t0, note: "시간 초과·연결 실패" };
      }
    }),
  );
}

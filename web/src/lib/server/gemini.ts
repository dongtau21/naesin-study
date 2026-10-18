// The only place that talks to Gemini. Free-tier models confirmed on ai.google.dev (2026-10-18).
export const MODEL_MAIN = "gemini-3.8-flash";
export const MODEL_LITE = "gemini-3.5-flash-lite";

const BASE = "https://generativelanguage.googleapis.com/v1beta";
// Gemini 3 thinks before answering (medium by default); give it room.
const TIMEOUT_MS = 45_000;

export type KeyCheck = "ok" | "invalid" | "quota" | "network";
export type AiFailure = "invalid" | "quota" | "failed";

function classify(status: number, body?: unknown): AiFailure {
  if (status === 401 || status === 403) return "invalid";
  if (status === 429) return "quota";
  if (status === 400) {
    // A 400 is a bad key only when Google says so; otherwise our request was wrong.
    const details = (body as { error?: { details?: { reason?: string }[] } } | undefined)?.error?.details ?? [];
    return details.some((d) => d?.reason === "API_KEY_INVALID") ? "invalid" : "failed";
  }
  return "failed";
}

async function bodyOf(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

/** Does Google accept this key? The key travels in a header, never in the URL (URLs end up in logs). */
export async function verifyKey(key: string): Promise<KeyCheck> {
  try {
    const res = await fetch(`${BASE}/models?pageSize=1`, {
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return "ok";
    // Listing models with a bad key answers 400 API_KEY_INVALID (or 401/403).
    const kind = res.status === 400 ? "invalid" : classify(res.status);
    return kind === "failed" ? "network" : kind;
  } catch {
    return "network";
  }
}

/** One structured call: Gemini must answer JSON matching `schema`. */
export async function generateJson<T>(opts: {
  key: string;
  model: string;
  system: string;
  prompt: string;
  schema: unknown;
}): Promise<{ ok: true; data: T } | { ok: false; reason: AiFailure }> {
  try {
    const res = await fetch(`${BASE}/models/${opts.model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": opts.key, "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
        generationConfig: { responseMimeType: "application/json", responseSchema: opts.schema },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, reason: classify(res.status, await bodyOf(res)) };
    const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
    const text = (body.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => typeof p.text === "string" && !p.thought)
      .map((p) => p.text)
      .join("");
    if (!text) return { ok: false, reason: "failed" };
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

// The only place that talks to Gemini. Free-tier models confirmed on ai.google.dev (2026-10-18).
export const MODEL_MAIN = "gemini-3.8-flash";
export const MODEL_LITE = "gemini-3.5-flash-lite";

const BASE = "https://generativelanguage.googleapis.com/v1beta";
const TIMEOUT_MS = 20_000;

export type KeyCheck = "ok" | "invalid" | "quota" | "network";
export type AiFailure = "invalid" | "quota" | "failed";

function classify(status: number): AiFailure {
  if (status === 400 || status === 401 || status === 403) return "invalid";
  if (status === 429) return "quota";
  return "failed";
}

/** Does Google accept this key? The key travels in a header, never in the URL (URLs end up in logs). */
export async function verifyKey(key: string): Promise<KeyCheck> {
  try {
    const res = await fetch(`${BASE}/models?pageSize=1`, {
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return "ok";
    const kind = classify(res.status);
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
    if (!res.ok) return { ok: false, reason: classify(res.status) };
    const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return { ok: false, reason: "failed" };
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

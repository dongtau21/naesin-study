import { cookies } from "next/headers";
import { LITE_COOKIE, type LiteMode } from "@/lib/aiLite";
import { poolJson } from "./pool";

// The only place that talks to Gemini. Free-tier models confirmed on ai.google.dev (2026-10-18).
export const MODEL_MAIN = "gemini-3.8-flash";
export const MODEL_LITE = "gemini-3.5-flash-lite";
// One step down for the main work when MODEL_MAIN's daily limit is used up (its own limit, same key).
// Not confirmed for every key: if Google refuses it, the call just reports the original limit.
export const MODEL_BACKUP = "gemini-3.5-flash";

const ROOT = "https://generativelanguage.googleapis.com";
const BASE = `${ROOT}/v1beta`;
// Gemini 3 thinks before answering (medium by default); give it room.
const TIMEOUT_MS = 45_000;
const MEDIA_TIMEOUT_MS = 90_000;

/** A photo sent inline (≤ 20MB per request in total) or a file uploaded with uploadFile (PDFs). */
export type MediaPart = { inline: { mime: string; base64: string } } | { file: { mime: string; uri: string } };

function toPart(p: MediaPart) {
  return "inline" in p
    ? { inline_data: { mime_type: p.inline.mime, data: p.inline.base64 } }
    : { file_data: { mime_type: p.file.mime, file_uri: p.file.uri } };
}

export type KeyCheck = "ok" | "invalid" | "quota" | "network";
/** quota = today's limit is used up; rate = too many calls this minute (try again shortly). */
export type AiFailure = "invalid" | "quota" | "rate" | "failed";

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
    return kind === "failed" ? "network" : kind === "rate" ? "quota" : kind;
  } catch {
    return "network";
  }
}

type JsonCall = {
  key: string;
  model: string;
  system: string;
  prompt: string;
  schema: unknown;
  parts?: MediaPart[];
  /** "low" for plain extraction (reading pages): much faster than the default medium thinking. */
  thinking?: "low" | "medium" | "high";
  /**
   * Allowed to go to the lighter model when the main model's daily limit is used up. Only for work the student
   * checks right away (chat, reading handwriting, schedule). Reading pages, making questions and grading stay on
   * the main model: their quality decides what gets studied, so they wait for the refill instead.
   */
  fallback?: boolean;
  /** Text-only work the app's shared free AIs (lib/server/pool) may take first, sparing the student's Gemini limit. */
  pool?: boolean;
};
type Once<T> = { ok: true; data: T } | { ok: false; reason: AiFailure; perDay?: boolean; retryMs?: number };

/** A 429 says which limit was hit: per minute (wait a little) or per day (this model is done for today). */
function quotaOf(body: unknown): { perDay: boolean; retryMs?: number } {
  const details = (body as { error?: { details?: { violations?: { quotaId?: string }[]; retryDelay?: string }[] } } | undefined)?.error?.details ?? [];
  const ids = details.flatMap((d) => d?.violations ?? []).map((v) => v?.quotaId ?? "");
  const delay = details.map((d) => d?.retryDelay).find((d) => typeof d === "string");
  const perMinute = ids.length > 0 && ids.every((id) => /PerMinute/i.test(id));
  return { perDay: !perMinute, retryMs: delay ? Math.ceil(parseFloat(delay) * 1000) : undefined };
}

/**
 * One structured call: Gemini must answer JSON matching `schema`.
 * - `pool` text work goes to the app's shared free AIs first (no student key, no student limit).
 * - Per-minute limit: wait once (≤ 15s, as Google asks) and try again; still busy → "rate" (the screen waits and retries).
 * - Daily limit of MODEL_MAIN: MODEL_BACKUP (one step down, own limit); with `fallback` also MODEL_LITE.
 *   Either way the app shows a notice that a different AI is answering today (LITE_COOKIE).
 */
export async function generateJson<T>(opts: JsonCall): Promise<{ ok: true; data: T } | { ok: false; reason: AiFailure }> {
  if (opts.pool && !opts.parts?.length) {
    const data = await poolJson<T>({ system: opts.system, prompt: opts.prompt, schema: opts.schema });
    if (data) return { ok: true, data };
  }
  let res = await callOnce<T>(opts);
  if (!res.ok && res.reason === "quota" && !res.perDay) {
    if (res.retryMs === undefined || res.retryMs > 15_000) return { ok: false, reason: "rate" };
    const ms = res.retryMs;
    await new Promise((r) => setTimeout(r, ms));
    res = await callOnce<T>(opts);
    if (!res.ok && res.reason === "quota" && !res.perDay) return { ok: false, reason: "rate" };
  }
  if (!res.ok && res.reason === "quota" && opts.model === MODEL_MAIN) {
    const backup = await callOnce<T>({ ...opts, model: MODEL_BACKUP });
    if (backup.ok) {
      await markLite("backup");
      return backup;
    }
    if (opts.fallback) {
      const lite = await callOnce<T>({ ...opts, model: MODEL_LITE, thinking: undefined });
      if (lite.ok) {
        await markLite("lite");
        return lite;
      }
    }
  }
  return res.ok ? res : { ok: false, reason: res.reason };
}

/** Tell the app another model is answering, until Google refills the limit (midnight Pacific). */
async function markLite(mode: LiteMode) {
  try {
    const now = new Date();
    const refill = new Date(now);
    refill.setUTCHours(8, 0, 0, 0); // midnight PST = 08:00 UTC (PDT refills an hour earlier; the notice may linger)
    if (refill <= now) refill.setUTCDate(refill.getUTCDate() + 1);
    const jar = await cookies();
    if (mode === "backup" && jar.get(LITE_COOKIE)?.value === "lite") return; // already told the bigger news
    jar.set(LITE_COOKIE, mode, { maxAge: Math.round((refill.getTime() - now.getTime()) / 1000), path: "/", sameSite: "lax" });
  } catch {
    // not inside a request (tests): nothing to tell
  }
}

async function callOnce<T>(opts: JsonCall): Promise<Once<T>> {
  try {
    const res = await fetch(`${BASE}/models/${opts.model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": opts.key, "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: [{ role: "user", parts: [...(opts.parts ?? []).map(toPart), { text: opts.prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: opts.schema,
          ...(opts.thinking ? { thinkingConfig: { thinkingLevel: opts.thinking } } : {}),
        },
      }),
      signal: AbortSignal.timeout(opts.parts?.length ? MEDIA_TIMEOUT_MS : TIMEOUT_MS),
    });
    if (!res.ok) {
      const err = await bodyOf(res);
      const reason = classify(res.status, err);
      return reason === "quota" ? { ok: false, reason, ...quotaOf(err) } : { ok: false, reason };
    }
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

/**
 * Upload a file (PDF) with the Files API so later calls can point at it. Google keeps it ~48 hours.
 * Resumable protocol: start → upload URL in x-goog-upload-url → "upload, finalize" → poll until ACTIVE.
 */
export async function uploadFile(
  key: string,
  bytes: Uint8Array,
  mime: string,
  displayName: string,
  opts: { pollMs?: number; maxPolls?: number } = {},
): Promise<{ ok: true; uri: string; expiresAt: string | null } | { ok: false; reason: AiFailure }> {
  const pollMs = opts.pollMs ?? 2000;
  const maxPolls = opts.maxPolls ?? 30;
  try {
    const start = await fetch(`${ROOT}/upload/v1beta/files`, {
      method: "POST",
      headers: {
        "x-goog-api-key": key,
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(bytes.byteLength),
        "X-Goog-Upload-Header-Content-Type": mime,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ file: { display_name: displayName.slice(0, 100) } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!start.ok) return { ok: false, reason: classify(start.status, await bodyOf(start)) };
    const uploadUrl = start.headers.get("x-goog-upload-url");
    if (!uploadUrl) return { ok: false, reason: "failed" };

    const done = await fetch(uploadUrl, {
      method: "POST",
      headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize", "Content-Length": String(bytes.byteLength) },
      body: bytes as unknown as BodyInit,
      signal: AbortSignal.timeout(MEDIA_TIMEOUT_MS),
    });
    if (!done.ok) return { ok: false, reason: classify(done.status, await bodyOf(done)) };
    let file = ((await done.json()) as { file?: GeminiFile }).file;
    if (!file?.name || !file.uri) return { ok: false, reason: "failed" };

    for (let i = 0; file.state === "PROCESSING" && i < maxPolls; i++) {
      if (pollMs) await new Promise((r) => setTimeout(r, pollMs));
      const res = await fetch(`${BASE}/${file.name}`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) return { ok: false, reason: classify(res.status) };
      file = (await res.json()) as GeminiFile;
    }
    if (file.state !== "ACTIVE" && file.state !== undefined) return { ok: false, reason: "failed" };
    return { ok: true, uri: file.uri!, expiresAt: file.expirationTime ?? null };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

type GeminiFile = { name?: string; uri?: string; state?: "PROCESSING" | "ACTIVE" | "FAILED"; expirationTime?: string };

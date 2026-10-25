import { cookies } from "next/headers";
import { LITE_COOKIE, type LiteMode } from "@/lib/aiLite";
import { poolJson, type PoolKind } from "./pool";

// The only place that talks to Gemini. Free-tier models confirmed on ai.google.dev (2026-10-18).
export const MODEL_MAIN = "gemini-3.8-flash";
export const MODEL_LITE = "gemini-3.5-flash-lite";
/**
 * Every Gemini model has its own free limits (per minute and per day), so when one is used up the next answers.
 * Best first; listed for our key on 2026-10-19. A model Google doesn't offer a key is skipped.
 */
export const MAIN_LADDER = ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3-flash-preview"];
export const LITE_LADDER = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
/**
 * 채팅(캐릭터 말투)용 순서: 실제 크기 질문(팩 41개 상황 + 지난 대화 12줄)으로 잰 첫 글자까지 시간 (10-25) —
 * 3.5 1.1~1.4초, 3.7 1.2~9.6초, 3.6 1.4~2.4초, 3.8 5~17초. 말투는 넷 다 맞음 (Groq 등 공용 AI는 말투가 틀려 예비로만).
 */
export const CHAT_LADDER = ["gemini-3.5-flash", "gemini-3.6-flash", "gemini-3.7-flash", "gemini-3.8-flash", "gemini-3-flash-preview"];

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
  /** Text-only work the app's shared free AIs (lib/server/pool) take first, sparing Gemini's limits. */
  pool?: PoolKind;
  /**
   * 채팅처럼 빨라야 하는 일: pool(공용 무료 AI, Groq 등 ~1초)과 Gemini를 동시에 출발시켜 먼저 온 쓸 만한 답을 쓴다.
   * accept가 false인 답(빈 reply 등)은 버리고 나머지를 기다린다.
   */
  race?: boolean;
  accept?: (data: unknown) => boolean;
  /** 이 순서로 모델을 부른다 (model 대신; 채팅은 CHAT_LADDER). fallback이면 뒤에 LITE_LADDER */
  models?: string[];
  /** Group work only: friends' keys they agreed to share (after the person's own key, before the app's). */
  moreKeys?: string[];
  /** wait this long for one answer (default 45s; health checks use less) */
  timeoutMs?: number;
  /**
   * 이 시간(ms) 안에 모델이 말을 시작하지 않으면(생각 요약·글자 둘 다 없음) 다음 모델을 같이 부른다.
   * 기본 8초(사진·PDF 20초) — 요즘 3.8·3.7이 아무 말 없이 40~80초 붙잡는다(10-24 측정). 채팅은 1.5초.
   */
  hedgeMs?: number;
  /**
   * 말을 시작한 모델이 이 시간(ms) 동안 글자를 안 보내면 (말하다 멈춤) 다음 모델도 같이 불러 먼저 끝난 답을 쓴다.
   * 화면엔 하던 말이 그대로 남는다. 채팅 3.5가 첫 글자 2초 뒤 26초 멈춘 적 있음 (10-25 측정).
   */
  stallMs?: number;
  /** hedgeMs마다 하나씩 더, 동시에 최대 몇 개까지 (기본 2) */
  hedgeMax?: number;
  /** 글자가 오는 대로 받기 (스트리밍): 지금까지 온 JSON 글자 전부. ""는 "처음부터 다시"(이끌던 모델이 중간에 멈춤) */
  onText?: (raw: string) => void;
  signal?: AbortSignal;
};
/** 방금 503(사용자 많음)·시간 초과였던 모델은 잠깐(3분) 건너뛴다 — 매번 느린 모델부터 기다리지 않게 (서버가 살아 있는 동안만 기억) */
const COOL_MS = 3 * 60_000;
/** 더 먼저 불렀는데 다른 모델보다 늦게 말한 모델 (요즘 3.8·3.7이 40~80초 붙잡음, 10-24 측정): 10분 뒤로 */
const SLOW_MS = 10 * 60_000;
const coolUntil = new Map<string, number>();
const cooling = (model: string) => (coolUntil.get(model) ?? 0) > Date.now();
/** tests only */
export const resetCooling = () => coolUntil.clear();
/**
 * 서버는 자주 새로 뜨면 쉬는 모델을 잊는다 → 채팅 답에 실어 기기에 맡겼다가 다음 채팅 때 돌려받는다.
 * 지금 쉬는 모델 → 언제까지(ms). 아는 모델만, 최대 10분 뒤까지만 받는다.
 */
export function coolingNow(): Record<string, number> {
  const now = Date.now();
  return Object.fromEntries([...coolUntil].filter(([, t]) => t > now));
}
export function adoptCooling(raw: unknown): void {
  if (!raw || typeof raw !== "object") return;
  const now = Date.now();
  for (const [m, t] of Object.entries(raw as Record<string, unknown>))
    if ([...MAIN_LADDER, ...LITE_LADDER].includes(m) && typeof t === "number" && t > now) coolUntil.set(m, Math.max(coolUntil.get(m) ?? 0, Math.min(t, now + SLOW_MS)));
}

/** 생각 요약·글자가 처음 오는 순간 = 이 모델은 살아 있다 */
type Chunk = (raw: string | null) => void;
type Once<T> = { ok: true; data: T } | { ok: false; reason: AiFailure | "missing"; perDay?: boolean; retryMs?: number; busy?: boolean };

/** A 429 says which limit was hit: per minute (wait a little) or per day (this model is done for today). */
function quotaOf(body: unknown): { perDay: boolean; retryMs?: number } {
  const details = (body as { error?: { details?: { violations?: { quotaId?: string }[]; retryDelay?: string }[] } } | undefined)?.error?.details ?? [];
  const ids = details.flatMap((d) => d?.violations ?? []).map((v) => v?.quotaId ?? "");
  const delay = details.map((d) => d?.retryDelay).find((d) => typeof d === "string");
  const perMinute = ids.length > 0 && ids.every((id) => /PerMinute/i.test(id));
  return { perDay: !perMinute, retryMs: delay ? Math.ceil(parseFloat(delay) * 1000) : undefined };
}

/**
 * One structured call: the AI must answer JSON matching `schema`.
 * 1. `pool` text work goes to the app's shared free AIs first (Groq, OpenRouter, …; no Gemini limit used).
 * 2. Then Gemini, walking down its ladder whenever a model's limit (minute or day) is used up or it isn't offered.
 *    `fallback` work may also walk the light ladder. A timeout or broken answer is not walked: the screen retries.
 * 3. Answered by anything below the best model → the app shows a notice (LITE_COOKIE).
 * All used up: "rate" when only per-minute limits were hit (wait a little), else "quota" (refills at 4~5pm).
 */
export async function generateJson<T>(opts: JsonCall): Promise<{ ok: true; data: T } | { ok: false; reason: AiFailure }> {
  if (opts.race && opts.pool && !opts.parts?.length) return race<T>(opts);
  if (opts.pool && !opts.parts?.length) {
    const pooled = await poolJson<T>({ kind: opts.pool, system: opts.system, prompt: opts.prompt, schema: opts.schema });
    if (pooled) return { ok: true, data: pooled.data };
  }
  const main = MAIN_LADDER.includes(opts.model);
  const ladder = opts.models?.length
    ? [...opts.models, ...(opts.fallback ? LITE_LADDER : [])]
    : [...(main ? MAIN_LADDER.slice(MAIN_LADDER.indexOf(opts.model)) : []), ...(!main || opts.fallback ? LITE_LADDER : [])];
  if (!ladder.length) ladder.push(opts.model);
  // own key, then friends' shared keys, then the app's; the best model on every key before a lesser one
  const keys = [...new Set([opts.key, ...(opts.moreKeys ?? []), process.env.GEMINI_API_KEY ?? ""].filter(Boolean))];
  // 쉬는 중인 모델은 뒤로 (전부 쉬는 중이면 원래 순서대로)
  const ready = ladder.filter((m) => !cooling(m));
  const order = ready.length ? [...ready, ...ladder.filter((m) => cooling(m))] : ladder;
  const steps = order.flatMap((model) => keys.map((key) => ({ key, model, i: ladder.indexOf(model) })));
  let onlyMinute = true;
  let limited = false;
  let invalid = false;
  const dead = new Set<string>();
  // a model Google says is overloaded (503) is overloaded for every key: skip it and go down the ladder
  const busy = new Set<string>();
  let failures = 0;
  // hedgeMs (채팅): 지금 모델이 그 시간 안에 답이 없으면 다음 모델도 같이 불러서 먼저 온 답을 쓴다
  type Step = (typeof steps)[number];
  type Done = { step: Step; res: Once<T> };
  const pending = [...steps];
  const active = new Map<Step, { p: Promise<Done>; ctl: AbortController; at: number }>();
  // 모든 호출은 스트리밍으로 받는다: 먼저 말을 시작한 모델(생각 요약이든 글자든)이 이끈다 —
  // 나머지는 끊고, 더 먼저 불렀는데 아직 말이 없는 모델은 한동안 뒤로
  let leader: Step | null = null;
  let lastAt = 0;
  const cut = new Set<Step>();
  const onChunk = (step: Step, raw: string | null) => {
    if (cut.has(step)) return;
    if (!leader || leader === step) lastAt = Date.now();
    if (!leader) {
      leader = step;
      const mine = active.get(step)?.at ?? Date.now();
      active.forEach((r, s) => {
        if (s === step) return;
        cut.add(s);
        r.ctl.abort();
        if (r.at < mine) coolUntil.set(s.model, Date.now() + SLOW_MS);
      });
    }
    if (leader === step && raw !== null) {
      opts.onText?.(raw);
      // JSON이 다 왔으면 연결이 닫히길 기다리지 않는다 (글은 다 왔는데 끝 신호가 20초 넘게 늦은 적 있음, 10-25 측정)
      if (raw.trimEnd().endsWith("}")) {
        try {
          finish?.({ step, res: { ok: true, data: JSON.parse(raw) as T } });
        } catch {
          // 아직 덜 옴
        }
      }
    }
  };
  let finish: ((d: Done) => void) | null = null;
  const early = new Promise<Done>((r) => (finish = r));
  const hedgeMs = opts.hedgeMs ?? (opts.parts?.length ? 20_000 : 8_000);
  const launch = (otherModel: boolean) => {
    const models = new Set([...active.keys()].map((s) => s.model));
    const at = pending.findIndex((s) => !dead.has(s.key) && !busy.has(s.model) && !(otherModel && models.has(s.model)));
    if (at < 0) return false;
    const [step] = pending.splice(at, 1);
    const ctl = new AbortController();
    const p = callOnce<T>({ ...opts, key: step.key, model: step.model, thinking: step.model.startsWith("gemini-2") ? undefined : opts.thinking, signal: opts.signal ? AbortSignal.any([ctl.signal, opts.signal]) : ctl.signal }, (raw) => onChunk(step, raw)).then((res) => ({ step, res }));
    active.set(step, { p, ctl, at: Date.now() });
    return true;
  };
  const stopAll = () => active.forEach((r) => r.ctl.abort());
  launch(false);
  while (active.size) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const room = active.size < (opts.hedgeMax ?? 2);
    const hedge: Promise<null> | null =
      hedgeMs && !leader && room
        ? new Promise<null>((r) => (timer = setTimeout(() => r(null), hedgeMs)))
        : opts.stallMs && leader && room
          ? new Promise<null>((r) => (timer = setInterval(() => Date.now() - lastAt > opts.stallMs! && r(null), 250)))
          : null;
    const won: Done | null = await Promise.race([...[...active.values()].map((r) => r.p), early, ...(hedge ? [hedge] : [])]);
    clearTimeout(timer);
    clearInterval(timer);
    // 바깥에서 끊음(같이 출발한 무료 AI가 먼저 답함) — 느린 모델로 치지 않는다
    if (opts.signal?.aborted) {
      stopAll();
      return { ok: false, reason: "failed" };
    }
    if (!won) {
      if (!leader) launch(true); // 기다리는 사이 누가 말을 시작했으면 그대로
      else if (opts.stallMs) {
        launch(true); // 말하다 멈춤: 뒤에서 한 모델 더 (화면은 그대로)
        lastAt = Date.now();
      }
      continue;
    }
    const wonAt = active.get(won.step)?.at ?? 0;
    active.delete(won.step);
    const { step, res }: Done = won;
    // 우리가 끊은 것 (다른 모델이 먼저 말하기 시작함)
    if (cut.has(step)) continue;
    if (res.ok) {
      // 먼저 불렀는데 아직 답이 없는 모델은 한동안 뒤로
      active.forEach((r, s) => r.at < wonAt && coolUntil.set(s.model, Date.now() + SLOW_MS));
      stopAll();
      // 한꺼번에 끝까지 온 답(스트리밍이 아닌 모델)도 화면에 한 번은 보낸다
      if (opts.onText && leader !== step) opts.onText(JSON.stringify(res.data));
      if (step.i > 0 && main) await markLite(LITE_LADDER.includes(step.model) ? "lite" : "backup");
      return res;
    }
    if (leader === step) {
      // 이끌던 모델이 말하다 멈춤: 화면은 처음부터, 다음 모델로
      leader = null;
      opts.onText?.("");
    }
    if (res.reason === "invalid") {
      // a key Google refuses: try the next key (the shared one) instead of giving up
      invalid = true;
      dead.add(step.key);
    } else if (res.reason === "failed") {
      // overloaded / a timeout / a broken answer: rest this model a little, try the next (at most 3 slow failures)
      coolUntil.set(step.model, Date.now() + COOL_MS);
      if (res.busy) busy.add(step.model);
      else if (++failures >= 3) {
        stopAll();
        return { ok: false, reason: "failed" };
      }
    } else if (res.reason === "quota") {
      limited = true;
      if (res.perDay) onlyMinute = false;
    } else if (res.reason !== "missing") {
      stopAll();
      return { ok: false, reason: res.reason };
    }
    if (!active.size) launch(false);
  }
  return { ok: false, reason: limited ? (onlyMinute ? "rate" : "quota") : invalid ? "invalid" : "failed" };
}

/** pool과 Gemini 동시 출발 — 먼저 온 쓸 만한 답. pool이 이기면 Gemini는 끊는다(한도 아낌). */
async function race<T>(opts: JsonCall): Promise<{ ok: true; data: T } | { ok: false; reason: AiFailure }> {
  const ctl = new AbortController();
  const good = (d: unknown) => !opts.accept || opts.accept(d);
  const gemini = generateJson<T>({ ...opts, race: false, pool: undefined, signal: opts.signal ? AbortSignal.any([ctl.signal, opts.signal]) : ctl.signal });
  const pooled = poolJson<T>({ kind: opts.pool!, system: opts.system, prompt: opts.prompt, schema: opts.schema, timeoutMs: 15_000, budgetMs: 20_000 })
    .then((r) => (r && good(r.data) ? r.data : null))
    .catch(() => null);
  const first = await Promise.race([gemini.then((r) => ({ from: "gemini" as const, r })), pooled.then((d) => ({ from: "pool" as const, d }))]);
  const takePool = (d: T) => {
    ctl.abort();
    opts.onText?.(JSON.stringify(d));
    return { ok: true as const, data: d };
  };
  if (first.from === "pool") return first.d ? takePool(first.d) : gemini;
  if (first.r.ok && good(first.r.data)) return first.r;
  const d = await pooled;
  return d ? takePool(d) : first.r;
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

/** onChunk가 있으면 스트리밍(SSE)으로 받으며 생각 요약·글자가 올 때마다 알린다. */
async function callOnce<T>(opts: JsonCall, onChunk?: Chunk): Promise<Once<T>> {
  try {
    const stream = !!onChunk;
    const res = await fetch(`${BASE}/models/${opts.model}:${stream ? "streamGenerateContent?alt=sse" : "generateContent"}`, {
      method: "POST",
      headers: { "x-goog-api-key": opts.key, "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: [{ role: "user", parts: [...(opts.parts ?? []).map(toPart), { text: opts.prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: opts.schema,
          // includeThoughts: 생각하는 동안에도 요약이 먼저 와서 "살아 있음"을 바로 안다
          ...(opts.thinking ? { thinkingConfig: { thinkingLevel: opts.thinking, ...(stream ? { includeThoughts: true } : {}) } } : {}),
        },
      }),
      signal: AbortSignal.any([AbortSignal.timeout(opts.timeoutMs ?? (opts.parts?.length ? MEDIA_TIMEOUT_MS : TIMEOUT_MS)), ...(opts.signal ? [opts.signal] : [])]),
    });
    if (!res.ok) {
      const err = await bodyOf(res);
      if (res.status === 404) return { ok: false, reason: "missing" }; // this key isn't offered that model
      if (res.status === 503) return { ok: false, reason: "failed", busy: true }; // "high demand" — the next model answers
      const reason = classify(res.status, err);
      return reason === "quota" ? { ok: false, reason, ...quotaOf(err) } : { ok: false, reason };
    }
    const text = stream && res.body ? await readStream(res.body, onChunk!) : textOf(await res.json());
    if (!text) return { ok: false, reason: "failed" };
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

type GenBody = { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
const textOf = (body: GenBody) =>
  (body.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => typeof p.text === "string" && !p.thought)
    .map((p) => p.text)
    .join("");

/** SSE("data: {...}" 줄들)를 읽으며 지금까지 온 글자를 계속 알려 준다 (생각 요약만 온 조각은 null). SSE가 아니면 통째 JSON. */
async function readStream(body: ReadableStream<Uint8Array>, onChunk: Chunk) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let text = "";
  let all = "";
  let sse = false;
  const line = (l: string) => {
    if (!l.startsWith("data:")) return;
    sse = true;
    try {
      const add = textOf(JSON.parse(l.slice(5)) as GenBody);
      if (add) text += add;
      onChunk(add ? text : null);
    } catch {
      // 반쪽 줄은 없음 (줄 단위로 자름); 깨진 줄은 건너뜀
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const piece = dec.decode(value, { stream: true });
    if (all.length < 1_000_000) all += piece;
    buf += piece;
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    lines.forEach((l) => line(l.trim()));
  }
  line(buf.trim());
  if (sse) return text;
  // 스트리밍이 아닌 답(통째 JSON)
  const whole = textOf(JSON.parse(all) as GenBody);
  if (whole) onChunk(whole);
  return whole;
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

/** 관리자 패널: is each Gemini model answering on the app's shared key right now, or used up for today? */
export async function pingGemini(): Promise<{ model: string; state: "ok" | "limit" | "minute" | "missing" | "error"; ms: number }[]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return [];
  return Promise.all(
    [...MAIN_LADDER, ...LITE_LADDER].map(async (model) => {
      const t0 = Date.now();
      const res = await callOnce<{ a?: string }>({ key, model, system: "짧게", prompt: "광합성이 일어나는 세포 소기관 한 단어", timeoutMs: 10_000, schema: { type: "OBJECT", properties: { a: { type: "STRING" } } } });
      const ms = Date.now() - t0;
      if (res.ok) return { model, state: "ok" as const, ms };
      if (res.reason === "missing") return { model, state: "missing" as const, ms };
      if (res.reason === "quota") return { model, state: res.perDay ? ("limit" as const) : ("minute" as const), ms };
      return { model, state: "error" as const, ms };
    }),
  );
}

import { SLOTS_SCHEMA, validateSlots, type Slot } from "@/lib/schedule";
import { loadMyKey } from "@/lib/server/aiKey";
import { generateJson, MODEL_MAIN } from "@/lib/server/gemini";
import { apiUser, json } from "@/lib/server/session";

const MAX_TEXT = 2000;

export const maxDuration = 60;

const SYSTEM = `너는 한국 고등학생의 하루 일과를 시간표로 정리하는 도우미야.
학생이 자유롭게 적은 일과를 요일별 칸으로 나눠.
- 요일: mon tue wed thu fri sat sun. "평일"은 mon~fri, "주말"은 sat sun.
- 시간: 24시간 HH:MM. "4시 반"이 학교 끝이면 16:30처럼 맥락으로 오전/오후를 판단해.
- kind: school(학교), academy(학원), self(자습·공부), sleep(잠: start는 자는 시각, end는 일어나는 시각), other.
- label: 짧게 (예: "영어학원").
- 학생이 쉰다고 한 요일은 칸을 만들지 마. 적지 않은 건 지어내지 마.`;

/** Turn free text into weekday slots with the person's own key. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);

  const body = (await request.json().catch(() => ({}))) as { text?: unknown };
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_TEXT) return json({ ok: false, reason: "length" }, 400);

  if (!process.env.AI_KEY_SECRET) return json({ ok: false, reason: "config" }, 500);
  const key = await loadMyKey(me.supabase, me.userId);
  if (!key) return json({ ok: false, reason: "nokey" });

  const result = await generateJson<unknown>({ key, model: MODEL_MAIN, fallback: true, pool: "chat", system: SYSTEM, prompt: text, schema: SLOTS_SCHEMA });
  if (!result.ok) return json({ ok: false, reason: result.reason });

  const slots = validateSlots(result.data);
  if (slots.length === 0) return json({ ok: false, reason: "empty" });
  return json({ ok: true, slots });
}

/** Save what the person confirmed (slots are re-validated; the client is never trusted). */
export async function PUT(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);

  const body = (await request.json().catch(() => ({}))) as { raw?: unknown; slots?: unknown };
  const raw = typeof body.raw === "string" ? body.raw.trim().slice(0, MAX_TEXT) : "";
  const slots: Slot[] = validateSlots(body.slots);
  if (!raw || slots.length === 0) return json({ ok: false, reason: "empty" }, 400);

  const { data, error } = await me.supabase
    .from("schedules")
    .upsert({ user_id: me.userId, raw, slots, updated_at: new Date().toISOString() })
    .select("user_id");
  return json({ ok: !error && data?.length === 1 });
}

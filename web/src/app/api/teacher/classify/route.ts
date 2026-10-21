import { loadGroupKeys, loadMyKey } from "@/lib/server/aiKey";
import { generateJson, MODEL_LITE } from "@/lib/server/gemini";
import { listPacks } from "@/lib/server/packs";
import { apiUser, json } from "@/lib/server/session";
import { SUBJECTS } from "@/lib/setup";

export const maxDuration = 30;

const SCHEMA = { type: "OBJECT", properties: { pack_id: { type: "STRING" }, what: { type: "STRING" } }, required: ["pack_id", "what"] };

/**
 * AI 탭에 사진을 고르면: 어느 단원(팩) 문제·자료 같은지 가벼운 모델로 한 번 본다 ("AI가 보기엔: 한국사 2-4 … 같아요").
 * 실패하면(키·한도·느림) ok:false — 화면은 그 줄만 숨기고 버튼은 그대로.
 */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { image?: unknown };
  if (typeof b.image !== "string" || b.image.length < 100 || b.image.length > 4_000_000) return json({ ok: false, reason: "invalid" }, 400);
  const [key, moreKeys] = await Promise.all([loadMyKey(me.supabase, me.userId), loadGroupKeys(me.supabase)]);
  const packs = listPacks();
  const list = packs.map((p) => `[${p.id}] ${SUBJECTS.find((s) => s.id === p.subject)?.name ?? p.subject} · ${p.title}`).join("\n");
  const res = await generateJson<{ pack_id?: string; what?: string }>({
    key: key ?? "",
    moreKeys,
    model: MODEL_LITE,
    fallback: true,
    thinking: "low",
    timeoutMs: 15_000,
    system: "고등학생이 보낸 교재·문제집·필기 사진이 아래 단원 목록 중 어디 것인지 고른다. 확실하지 않으면 pack_id는 빈칸.",
    prompt: `단원 목록:\n${list}\n\npack_id = 목록의 id 하나(또는 빈칸). what = '4·19 혁명 문제'처럼 사진 내용 8~20자.`,
    schema: SCHEMA,
    parts: [{ inline: { mime: "image/jpeg", base64: b.image } }],
  });
  if (!res.ok) return json({ ok: false, reason: res.reason });
  const pack = packs.find((p) => p.id === res.data.pack_id);
  if (!pack) return json({ ok: false, reason: "unsure" });
  return json({ ok: true, packId: pack.id, title: pack.title, subject: pack.subject, what: String(res.data.what ?? "").slice(0, 40) });
}

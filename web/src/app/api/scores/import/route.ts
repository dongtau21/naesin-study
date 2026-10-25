import { loadGroupKeys, loadMyKey } from "@/lib/server/aiKey";
import { MODEL_MAIN, type MediaPart } from "@/lib/server/gemini";
import type { ImportKind } from "@/lib/scoreImport";
import { readScores } from "@/lib/server/scoreImport";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 90;

/**
 * 성적 가져오기: 학교 앱(리로스쿨 등) 성적 화면 캡처 최대 4장(합쳐 4MB 안) 또는 복사한 글 → 과목별 숫자 (저장은 화면에서 학생이 확인하고).
 * 캡처는 AI에게만 보내고 저장하지 않는다.
 */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { files?: { mime?: unknown; data?: unknown }[]; text?: unknown; kind?: unknown };
  const OK = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  const parts: MediaPart[] = (Array.isArray(b.files) ? b.files : [])
    .filter((f) => typeof f?.mime === "string" && OK.includes(f.mime) && typeof f.data === "string" && f.data.length < 5_500_000)
    .slice(0, 4)
    .map((f) => ({ inline: { mime: f.mime as string, base64: f.data as string } }));
  const text = typeof b.text === "string" ? b.text.trim().slice(0, 6000) : "";
  if (!parts.length && !text) return json({ ok: false, reason: "invalid" }, 400);
  const hint = b.kind === "term" || b.kind === "mid" || b.kind === "final" ? (b.kind as ImportKind) : null;
  const [key, moreKeys] = await Promise.all([loadMyKey(me.supabase, me.userId), loadGroupKeys(me.supabase)]);
  const res = await readScores({ key: key ?? "", moreKeys, model: MODEL_MAIN, fallback: true }, { parts, text, hint });
  return res.ok ? json({ ok: true, ...res.data }) : json({ ok: false, reason: res.reason });
}

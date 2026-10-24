import { loadPrefs, savePrefs } from "@/lib/prefs";
import { apiUser, json } from "@/lib/server/session";

/** 앱 둘러보기를 봤음 (다음부터 처음에 안 뜸) */
export async function POST() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const prefs = await loadPrefs(me.supabase);
  if (prefs.tour) return json({ ok: true });
  return json(await savePrefs(me.supabase, { ...prefs, tour: true }));
}

import { publicKey } from "@/lib/server/push";
import { apiUser, json } from "@/lib/server/session";

/** 기기 등록용 공개 키. setup = 관리자가 SQL 0026을 아직 안 돌림. */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const key = await publicKey(me);
  return key ? json({ ok: true, key }) : json({ ok: false, reason: "setup" });
}

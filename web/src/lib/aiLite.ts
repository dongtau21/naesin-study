/** Set (readable by the page) while another Gemini model stands in for the main one today. */
export const LITE_COOKIE = "ai-lite";
/** backup = one step down for everything; lite = the light model also answers chat/handwriting. */
export type LiteMode = "backup" | "lite";

export function liteMode(cookie: string): LiteMode | null {
  const v = cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${LITE_COOKIE}=`))
    ?.slice(LITE_COOKIE.length + 1);
  return v === "backup" || v === "lite" ? v : null;
}

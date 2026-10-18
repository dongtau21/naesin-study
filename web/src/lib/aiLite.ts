/** Set (readable by the page) while the lighter AI model stands in for the main one today. */
export const LITE_COOKIE = "ai-lite";

export function liteOn(cookie: string): boolean {
  return cookie.split(";").some((c) => c.trim() === `${LITE_COOKIE}=1`);
}

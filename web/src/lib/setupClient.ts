"use client";

import { createBrowserSupabase } from "@/lib/supabase/client";

export const AI_MESSAGES: Record<string, string> = {
  invalid: "키가 맞지 않아요. 복사한 키를 다시 붙여넣어 주세요.",
  quota: "오늘 무료 AI 한도를 다 썼어요. 오후 4~5시쯤 다시 채워져요.",
  config: "앱 설정이 덜 됐어요. 관리자에게 알려주세요.",
  failed: "AI가 응답하지 않아요. 다시 시도해 주세요.",
  rate: "AI가 1분 한도에 걸려서 잠깐 쉬는 중이에요. 곧 자동으로 이어서 해요.",
};

export function aiMessage(reason: string | undefined): string {
  return AI_MESSAGES[reason ?? ""] ?? AI_MESSAGES.failed;
}

export const SAVE_FAILED = "저장하지 못했어요. 다시 시도해 주세요.";

/** Record that the person read the privacy notice. */
export async function ackPrivacy(): Promise<{ ok: boolean }> {
  try {
    const supabase = createBrowserSupabase();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return { ok: false };
    const { data, error } = await supabase
      .from("profiles")
      .update({ privacy_ack_at: new Date().toISOString() })
      .eq("id", auth.user.id)
      .select("id");
    return { ok: !error && data?.length === 1 };
  } catch {
    return { ok: false };
  }
}

/** POST JSON to one of our setup APIs; network errors come back as { ok: false, reason: "failed" }. */
export async function postJson<T extends { ok: boolean; reason?: string }>(url: string, body: unknown, method = "POST"): Promise<T> {
  try {
    const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return (await res.json()) as T;
  } catch {
    return { ok: false, reason: "failed" } as T;
  }
}

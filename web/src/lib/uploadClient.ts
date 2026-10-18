"use client";

import { checkFiles, shrinkImage, storagePath, type MaterialKind } from "@/lib/materials";
import { createBrowserSupabase } from "@/lib/supabase/client";

export const UPLOAD_FAILED = "올리지 못했어요. 인터넷을 확인하고 다시 시도해 주세요.";

type Input = {
  kind: MaterialKind;
  subject: string | null;
  title: string;
  files: File[];
  range?: { from: number; to: number } | null;
  onProgress?: (percent: number) => void;
};

/**
 * Photos are shrunk on the device, then everything goes straight to Storage (Vercel functions can't take
 * big uploads). The server row is created first so Storage policies can check ownership; on failure it's removed.
 */
export async function uploadMaterial(input: Input): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const check = checkFiles(input.kind, input.files);
  if (!check.ok) return check;

  let blobs: Blob[];
  try {
    blobs = check.mode === "pdf" ? input.files : await Promise.all(input.files.map(shrinkImage));
  } catch {
    return { ok: false, message: "사진을 열지 못했어요. 다른 사진으로 다시 시도해 주세요." };
  }
  const mime = check.mode === "pdf" ? "application/pdf" : "image/jpeg";
  const ext = check.mode === "pdf" ? "pdf" : "jpg";
  input.onProgress?.(5);

  const created = await post<{ ok: boolean; id?: string; ownerId?: string; reason?: string }>("/api/materials", {
    kind: input.kind,
    subject: input.subject,
    title: input.title,
    mime,
    fileCount: blobs.length,
    bytes: blobs.reduce((n, b) => n + b.size, 0),
    rangeFrom: input.range?.from ?? null,
    rangeTo: input.range?.to ?? null,
  });
  if (!created.ok || !created.id || !created.ownerId) return { ok: false, message: UPLOAD_FAILED };
  const id = created.id;

  const storage = createBrowserSupabase().storage.from("materials");
  for (let i = 0; i < blobs.length; i++) {
    const { error } = await storage.upload(storagePath(created.ownerId, id, i + 1, ext), blobs[i], { contentType: mime, upsert: false });
    if (error) {
      await post(`/api/materials/${id}`, undefined, "DELETE");
      return { ok: false, message: UPLOAD_FAILED };
    }
    input.onProgress?.(5 + Math.round(((i + 1) / blobs.length) * 90));
  }

  const done = await post<{ ok: boolean }>(`/api/materials/${id}/uploaded`, {});
  if (!done.ok) {
    await post(`/api/materials/${id}`, undefined, "DELETE");
    return { ok: false, message: UPLOAD_FAILED };
  }
  input.onProgress?.(100);
  return { ok: true, id };
}

async function post<T>(url: string, body: unknown, method = "POST"): Promise<T> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return (await res.json()) as T;
  } catch {
    return { ok: false } as T;
  }
}

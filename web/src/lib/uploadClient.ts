"use client";

import { checkFiles, MAX_PDF_BYTES, MAX_PDF_PARTS, shrinkImage, storagePath, type MaterialKind } from "@/lib/materials";
import { halve, planParts, type PageSpan } from "@/lib/pdfParts";
import { createBrowserSupabase } from "@/lib/supabase/client";

export const UPLOAD_FAILED = "올리지 못했어요. 인터넷을 확인하고 다시 시도해 주세요.";

type Input = {
  kind: MaterialKind;
  subject: string | null;
  title: string;
  files: File[];
  range?: { from: number; to: number } | null;
  onProgress?: (percent: number) => void;
  /** "cutting" while a big PDF is cut on the phone */
  onStage?: (stage: "cutting" | "uploading") => void;
};

type Cut = { ok: true; blobs: Blob[]; range: PageSpan | null } | { ok: false; message: string };

/**
 * PDFs: with an exam range, only those pages go up; anything over 50MB goes up in parts (≤40MB, 10-page aligned).
 * The server sees range pages = sum of the parts' pages and reads them in a row with the original page numbers.
 */
async function cutPdf(file: File, range: PageSpan | null): Promise<Cut> {
  if (!range && file.size <= MAX_PDF_BYTES) return { ok: true, blobs: [file], range: null };
  const { PDFDocument } = await import("pdf-lib");
  let src: Awaited<ReturnType<typeof PDFDocument.load>>;
  try {
    src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
  } catch {
    return { ok: false, message: "PDF를 열지 못했어요. 다른 PDF로 다시 시도해 주세요." };
  }
  const pageCount = src.getPageCount();
  const span = { from: Math.max(1, range?.from ?? 1), to: Math.min(pageCount, range?.to ?? pageCount) };
  if (span.from > span.to) return { ok: false, message: `이 PDF는 ${pageCount}쪽까지 있어요. 범위를 다시 확인해 주세요.` };
  // the whole file is the range and small enough: send it as it is
  if (span.from === 1 && span.to === pageCount && file.size <= MAX_PDF_BYTES) return { ok: true, blobs: [file], range: null };

  const queue = planParts(span, file.size, pageCount);
  const blobs: Blob[] = [];
  while (queue.length) {
    const part = queue.shift()!;
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, Array.from({ length: part.to - part.from + 1 }, (_, i) => part.from - 1 + i));
    pages.forEach((p) => out.addPage(p));
    const bytes = await out.save();
    if (bytes.length > MAX_PDF_BYTES) {
      const halves = halve(part);
      if (!halves) return { ok: false, message: "쪽 하나하나가 너무 큰 PDF예요. 해상도를 낮춰 저장해서 올려 주세요." };
      queue.unshift(...halves);
      continue;
    }
    blobs.push(new Blob([bytes as BlobPart], { type: "application/pdf" }));
    if (blobs.length > MAX_PDF_PARTS) return { ok: false, message: "범위가 너무 길어요. 시험 범위만 골라서 올려 주세요." };
  }
  return { ok: true, blobs, range: span };
}

/**
 * Photos are shrunk on the device, then everything goes straight to Storage (Vercel functions can't take
 * big uploads). The server row is created first so Storage policies can check ownership; on failure it's removed.
 */
export async function uploadMaterial(input: Input): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const check = checkFiles(input.kind, input.files);
  if (!check.ok) return check;

  let blobs: Blob[];
  let range = input.range ?? null;
  if (check.mode === "pdf") {
    input.onStage?.("cutting");
    const cut = await cutPdf(input.files[0], range).catch((): Cut => ({ ok: false, message: "PDF를 자르다가 멈췄어요. 휴대폰 메모리가 부족할 수 있어요. 범위를 줄여 다시 시도해 주세요." }));
    if (!cut.ok) return cut;
    blobs = cut.blobs;
    if (cut.range) range = cut.range;
    input.onStage?.("uploading");
  } else {
    try {
      blobs = await Promise.all(input.files.map(shrinkImage));
    } catch {
      return { ok: false, message: "사진을 열지 못했어요. 다른 사진으로 다시 시도해 주세요." };
    }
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
    rangeFrom: range?.from ?? null,
    rangeTo: range?.to ?? null,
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

export const MATERIAL_KINDS = ["textbook", "past_exam", "notice", "notes", "workbook"] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

type Accepts = "pdf" | "photos" | "either";

export const KIND_META: Record<MaterialKind, { label: string; hint: string; shared: boolean; accepts: Accepts; needsSubject: boolean }> = {
  textbook: { label: "교과서", hint: "PDF · 친구들과 같이 써요", shared: true, accepts: "pdf", needsSubject: true },
  past_exam: { label: "기출 시험지", hint: "PDF나 사진 · 친구들과 같이 써요", shared: true, accepts: "either", needsSubject: true },
  notice: { label: "범위표 · 시험 공지", hint: "사진이나 PDF · 친구들과 같이 써요", shared: true, accepts: "either", needsSubject: false },
  notes: { label: "오늘 필기", hint: "사진 · 나만 봐요", shared: false, accepts: "photos", needsSubject: true },
  workbook: { label: "문제집", hint: "사진이나 PDF · 나만 봐요", shared: false, accepts: "either", needsSubject: true },
};

export const MAX_PHOTOS = 20;
/** Storage's limit per file; bigger PDFs are cut on the phone (lib/pdfParts) */
export const MAX_PDF_BYTES = 50 * 1024 * 1024;
/** biggest PDF we try to open on a phone */
export const MAX_SOURCE_PDF_BYTES = 600 * 1024 * 1024;
/** parts one PDF may be cut into */
export const MAX_PDF_PARTS = 20;
export const PHOTO_LONG_SIDE = 1600;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

function hasFinal(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}

/** 은/는 */
export function topic(word: string) {
  return word + (hasFinal(word) ? "은" : "는");
}

/** 을/를 */
export function object(word: string) {
  return word + (hasFinal(word) ? "을" : "를");
}

/** 이에요/예요 */
export function copula(word: string) {
  return word + (hasFinal(word) ? "이에요" : "예요");
}

type Check = { ok: true; mode: "pdf" | "photos" } | { ok: false; message: string };

/** Everything we can tell before uploading, with the message the person sees. */
export function checkFiles(kind: MaterialKind, files: File[]): Check {
  if (files.length === 0) return { ok: false, message: "파일을 골라 주세요." };
  const pdfs = files.filter((f) => f.type === "application/pdf");
  const photos = files.filter((f) => IMAGE_TYPES.includes(f.type) || /\.(heic|heif)$/i.test(f.name));
  if (pdfs.length + photos.length !== files.length) return { ok: false, message: "PDF나 사진만 올릴 수 있어요." };
  if (pdfs.length && photos.length) return { ok: false, message: "PDF와 사진은 따로 올려 주세요." };

  const accepts = KIND_META[kind].accepts;
  if (pdfs.length) {
    if (accepts === "photos") return { ok: false, message: `${topic(KIND_META[kind].label.replace("오늘 ", ""))} 사진으로 올려 주세요.` };
    if (pdfs.length > 1) return { ok: false, message: "PDF는 한 번에 하나만 올릴 수 있어요." };
    if (pdfs[0].size > MAX_SOURCE_PDF_BYTES) return { ok: false, message: "PDF가 너무 커요 (600MB까지). 시험 범위 쪽만 따로 저장해서 올려 주세요." };
    return { ok: true, mode: "pdf" };
  }
  if (accepts === "pdf") return { ok: false, message: `${topic(KIND_META[kind].label)} PDF로 올려 주세요.` };
  if (photos.length > MAX_PHOTOS) return { ok: false, message: `사진은 한 번에 ${MAX_PHOTOS}장까지 올릴 수 있어요.` };
  return { ok: true, mode: "photos" };
}

/** Size that fits the long side within `max`, keeping the ratio and never enlarging. */
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export function storagePath(ownerId: string, materialId: string, n: number, ext: "jpg" | "pdf") {
  return `u/${ownerId}/${materialId}/${n}.${ext}`;
}

/** Shrink a photo on the device before upload: long side 1600px, JPEG 0.8 (also turns HEIC/PNG into JPEG). */
export async function shrinkImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = fitWithin(bitmap.width, bitmap.height, PHOTO_LONG_SIDE);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.8),
  );
}

/** Asked once after uploading notes; the answer helps plan today's path. */
export const CLASS_QUESTION = "오늘 수업에서 어려웠던 거 있어요?";

type HomeRow = { id: string; status: string; progress: number; total: number; title: string; mine: boolean };

/** What home should show about materials: keep reading mine → upload first → ready for the path. */
export function homeMaterialState(rows: HomeRow[]):
  | { kind: "none" }
  | { kind: "ready" }
  | { kind: "reading"; id: string; progress: number; total: number; title: string } {
  const reading = rows.find((r) => r.mine && (r.status === "ready" || r.status === "reading"));
  if (reading) return { kind: "reading", id: reading.id, progress: reading.progress, total: reading.total, title: reading.title };
  return rows.length ? { kind: "ready" } : { kind: "none" };
}

export function statusLabel(r: { status: string; progress: number; total: number }) {
  if (r.status === "done") return "읽음";
  if (r.status === "failed") return "다시 시도가 필요해요";
  if (r.status === "uploading") return "올리다 멈췄어요";
  return r.total > 0 ? `읽는 중 ${r.progress}/${r.total}` : "읽기 전";
}

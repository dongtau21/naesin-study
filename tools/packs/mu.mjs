// node mu.mjs <pdf> <from> <to> <outdir> [dpi]
import * as mupdf from "mupdf";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const [src, from, to, out, dpi = "110"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const doc = mupdf.Document.openDocument(readFileSync(src), "application/pdf");
const n = doc.countPages(); const s = Number(dpi) / 72;
for (let p = +from; p <= Math.min(+to, n); p++) {
  const pix = doc.loadPage(p - 1).toPixmap(mupdf.Matrix.scale(s, s), mupdf.ColorSpace.DeviceRGB, false, true);
  writeFileSync(`${out}/p${String(p).padStart(3, "0")}.png`, pix.asPNG());
}
console.log("pages", n);

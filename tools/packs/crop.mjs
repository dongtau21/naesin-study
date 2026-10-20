// node crop.mjs <pdf> <page> <x0> <y0> <x1> <y1> <dpi> <out>  (fractions of the page)
import * as mupdf from "mupdf";
import { readFileSync, writeFileSync } from "node:fs";
const [src, pg, x0, y0, x1, y1, dpi, out] = process.argv.slice(2);
const doc = mupdf.Document.openDocument(readFileSync(src), "application/pdf");
const page = doc.loadPage(+pg - 1);
const [a, b, c, d] = page.getBounds(); const w = c - a, h = d - b;
const s = +dpi / 72;
const dev = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [Math.round(w * x0 * s), Math.round(h * y0 * s), Math.round(w * x1 * s), Math.round(h * y1 * s)], false);
dev.clear(255);
const draw = new mupdf.DrawDevice(mupdf.Matrix.scale(s, s), dev);
page.run(draw, mupdf.Matrix.identity); draw.close();
writeFileSync(out, dev.asPNG());

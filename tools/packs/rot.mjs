// node rot.mjs <pdf> <page> <deg> <dpi> <out> [x0 y0 x1 y1]  — 옆으로 누운 스캔 쪽을 돌려서(필요하면 잘라서) 그림으로
import * as mupdf from "mupdf";
import { readFileSync, writeFileSync } from "node:fs";
const [src, page, deg, dpi, out, ...box] = process.argv.slice(2);
const doc = mupdf.Document.openDocument(readFileSync(src), "application/pdf");
const pg = doc.loadPage(+page - 1);
const s = +dpi / 72;
let m = mupdf.Matrix.concat(mupdf.Matrix.scale(s, s), mupdf.Matrix.rotate(+deg));
const full = pg.toPixmap(m, mupdf.ColorSpace.DeviceRGB, false, true);
const [w, h] = [full.getWidth(), full.getHeight()];
if (box.length === 4) {
  // 돌린 뒤 좌표의 비율로 자르기: 돌린 그림 기준 bbox를 원래 페이지 좌표로 옮기는 대신, 돌린 결과를 다시 그린다
  const [x0, y0, x1, y1] = box.map(Number);
  const b = pg.getBounds();
  const t = mupdf.Matrix.concat(m, mupdf.Matrix.translate(0, 0));
  const r = mupdf.Rect.transform(b, t);
  const shift = mupdf.Matrix.translate(-r[0] - x0 * w, -r[1] - y0 * h);
  const mm = mupdf.Matrix.concat(m, shift);
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, Math.round((x1 - x0) * w), Math.round((y1 - y0) * h)], false);
  pix.clear(255);
  const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
  pg.run(dev, mm);
  dev.close();
  writeFileSync(out, pix.asPNG());
} else writeFileSync(out, full.asPNG());
console.log("ok", w, h);

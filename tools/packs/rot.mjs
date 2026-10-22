// node rot.mjs <pdf> <page> <deg> <dpi> <out> [x0 y0 x1 y1]  — 옆으로 누운 스캔 쪽을 돌려서(필요하면 잘라서) 그림으로
// 자르는 비율은 '돌린 뒤' 그림 기준. 먼저 원래 쪽에서 잘라 PNG로 만든 다음, 그 PNG를 돌린다.
import * as mupdf from "mupdf";
import { readFileSync, writeFileSync } from "node:fs";
const [src, page, deg, dpi, out, ...box] = process.argv.slice(2);
const doc = mupdf.Document.openDocument(readFileSync(src), "application/pdf");
const pg = doc.loadPage(+page - 1);
const s = +dpi / 72;
const d = ((+deg % 360) + 360) % 360;
let png;
if (box.length === 4) {
  // 돌린 뒤 비율 → 원래 쪽 비율
  let [x0, y0, x1, y1] = box.map(Number);
  const back = (x, y) => (d === 90 ? [y, 1 - x] : d === 270 ? [1 - y, x] : d === 180 ? [1 - x, 1 - y] : [x, y]);
  const [a0, b0] = back(x0, y0);
  const [a1, b1] = back(x1, y1);
  const [u0, u1] = [Math.min(a0, a1), Math.max(a0, a1)];
  const [v0, v1] = [Math.min(b0, b1), Math.max(b0, b1)];
  const [bx0, by0, bx1, by1] = pg.getBounds();
  const W = bx1 - bx0;
  const H = by1 - by0;
  const m = mupdf.Matrix.concat(mupdf.Matrix.translate(-(bx0 + u0 * W), -(by0 + v0 * H)), mupdf.Matrix.scale(s, s));
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, Math.round((u1 - u0) * W * s), Math.round((v1 - v0) * H * s)], false);
  pix.clear(255);
  const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
  pg.run(dev, m);
  dev.close();
  png = pix.asPNG();
} else png = pg.toPixmap(mupdf.Matrix.scale(s, s), mupdf.ColorSpace.DeviceRGB, false, true).asPNG();
// 그림을 돌리기: PNG를 문서로 열어 회전해서 다시 그린다
const img = mupdf.Document.openDocument(png, "image/png").loadPage(0);
const rot = img.toPixmap(mupdf.Matrix.rotate(d), mupdf.ColorSpace.DeviceRGB, false, true);
writeFileSync(out, rot.asPNG());
console.log("ok", rot.getWidth(), rot.getHeight());

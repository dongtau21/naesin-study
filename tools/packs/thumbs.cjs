// node thumbs.cjs <dir> <from> <to> <out> [tw] [cols]
const { createCanvas, loadImage } = require("@napi-rs/canvas");
(async () => {
  const fs = require("fs");
  const [dir, from, to, out, tw = "260", cols = "8"] = process.argv.slice(2);
  const files = [];
  for (let p = +from; p <= +to; p++) { const f = `${dir}/p${String(p).padStart(3, "0")}.png`; if (fs.existsSync(f)) files.push(f); }
  const imgs = await Promise.all(files.map((f) => loadImage(f)));
  const w = +tw, h = Math.round(imgs[0].height * w / imgs[0].width), C = +cols, rows = Math.ceil(imgs.length / C);
  const c = createCanvas(w * C, h * rows); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  imgs.forEach((im, i) => { const x=(i % C) * w, y=Math.floor(i / C) * h; g.drawImage(im, x, y, w, h); g.fillStyle = "red"; g.font = "bold 20px sans-serif"; g.fillText(files[i].slice(-8, -4), x + 4, y + 20); });
  fs.writeFileSync(out, c.toBuffer("image/png"));
  console.log(files.length, c.width, c.height);
})();

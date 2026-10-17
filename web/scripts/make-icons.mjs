import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import path from "node:path";

const [, , webDir] = process.argv;
const font = pathToFileURL(path.join(webDir, "node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2")).href;
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, pad] of [["icon-192.png", 192, 0], ["icon-512.png", 512, 0], ["apple-touch-icon.png", 180, 0]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>@font-face{font-family:P;src:url(${font})}html,body{margin:0}
  div{width:${size}px;height:${size}px;background:#1CB0F6;display:grid;place-items:center;color:#fff;
  font:800 ${Math.round(size * 0.52)}px P;letter-spacing:-.04em;padding-bottom:${pad}px}</style><div>경</div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(webDir, "public/icons", name) });
}
await browser.close();

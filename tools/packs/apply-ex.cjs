// node apply-ex.cjs <packs dir> <id>  — ex/<id>.cjs { "checks.3": "긴 해설" } 을 팩에 넣는다
const fs = require("fs"); const path = require("path");
const [dir, id] = process.argv.slice(2);
const file = `${dir}/${id}.json`;
const p = JSON.parse(fs.readFileSync(file, "utf8"));
const ex = require(path.resolve(__dirname, "ex", `${id}.cjs`));
let n = 0;
for (const [k, text] of Object.entries(ex)) {
  const [key, i] = k.split(".");
  const q = p[key]?.[+i];
  if (!q || q.type === "essay") { console.log("MISSING", k); continue; }
  // 답과 해설의 정답 번호가 어긋나면 알림
  const m = text.match(/^정답 ([①②③④⑤])/);
  if (m && q.choices && "①②③④⑤".indexOf(m[1]) !== q.answer) console.log("ANSWER MISMATCH", k, m[1], q.answer + 1);
  if (q.type === "ox" && /^[○✗]/.test(text) && (text[0] === "○") !== q.answer) console.log("OX MISMATCH", k);
  q.explanation = text; n++;
}
fs.writeFileSync(file, JSON.stringify(p, null, 2) + "\n");
console.log(id, "updated", n);

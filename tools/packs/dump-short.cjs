// node dump-short.cjs <packs dir> <id>  → short explanations to rewrite
const fs = require("fs");
const [dir, id] = process.argv.slice(2);
const p = JSON.parse(fs.readFileSync(`${dir}/${id}.json`, "utf8"));
const out = [];
for (const k of ["checks", "practice1", "practice2", "practice3"]) p[k].forEach((q, i) => {
  if (q.type === "essay") return;
  if (q.explanation.replace(/\(?(867|510)제[^)]*\)?/g, "").trim().length >= 60) return;
  const ans = q.type === "ox" ? (q.answer ? "O" : "X") : q.choices.map((c, j) => (j === q.answer ? "*" : "") + (j + 1) + ")" + c).join(" ");
  out.push(`${k}.${i} | ${q.prompt.replace(/\n/g, " / ")} | ${ans} | ${q.explanation}`);
});
console.log(out.length); console.log(out.join("\n"));

// node merge510.cjs <extras.json>  — appends 510제 questions into packs (skips sources already present)
const fs = require("fs");
const dir = "C:/Users/dongt/projects/naesin-study/web/content/packs/korean_history/";
const ex = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
for (const [id, parts] of Object.entries(ex)) {
  const f = dir + id.replace("korean_history-", "") + ".json";
  const p = JSON.parse(fs.readFileSync(f, "utf8"));
  const seen = new Set([...p.checks, ...p.practice1, ...p.practice2, ...p.practice3, ...p.deep.questions].map((q) => q.source).filter(Boolean));
  // textbook lines go in front, in page order (they are the main 개념 설명; the old summary stays after as 정리)
  if (parts.textbook) {
    const fresh = parts.textbook.filter((l) => !p.lines.some((x) => x.text === l.text));
    const firstOld = p.lines.findIndex((l) => !l.page);
    const at = firstOld < 0 ? p.lines.length : firstOld;
    p.lines.splice(at, 0, ...fresh);
    if (fresh.length && p.lines[at + fresh.length] && !p.lines[at + fresh.length].heading?.startsWith("정리")) p.lines[at + fresh.length] = { ...p.lines[at + fresh.length], heading: "정리 · " + (p.lines[at + fresh.length].heading ?? "867제 핵심") };
  }
  for (const { before, line } of parts.insertLines ?? []) {
    if (p.lines.some((l) => l.text === line.text)) continue;
    const at = p.lines.findIndex((l) => l.text.startsWith(before));
    if (at < 0) throw new Error("no line " + before);
    if (line.heading && p.lines[at].heading) { p.lines[at] = { ...p.lines[at] }; }
    p.lines.splice(at, 0, line);
  }
  for (const [k, qs] of Object.entries(parts)) {
    if (k === "insertLines" || k === "textbook") continue;
    const target = k === "deep" ? p.deep.questions : p[k];
    for (const q of qs) {
      if (q.type !== "essay" && q.type !== "ox" && !(q.answer < q.choices.length)) throw new Error("bad answer " + q.source);
      if (q.source && seen.has(q.source)) continue;
      target.push(q);
    }
  }
  fs.writeFileSync(f, JSON.stringify(p, null, 2) + "\n");
  console.log(id, p.checks.length, p.practice1.length, p.practice2.length, p.practice3.length, p.deep.questions.length);
}

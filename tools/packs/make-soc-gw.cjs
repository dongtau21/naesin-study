// EBS 개념완성 통합사회2 문제를 사회 팩에 넣기: node tools/packs/make-soc-gw.cjs <repo 루트>
// gw/*.cjs 를 전부 읽어, 팩마다 "개념완성" 문제를 지우고 다시 넣는다 (여러 번 돌려도 같음).
// make-soc-XX.cjs(완자)로 팩을 다시 만들면 이것도 다시 돌릴 것.
const fs = require("fs");
const path = require("path");

const repo = process.argv[2] || path.resolve(__dirname, "../..");
const dir = path.join(repo, "web/content/packs/social");
const units = fs
  .readdirSync(path.join(__dirname, "gw"))
  .filter((f) => f.endsWith(".cjs"))
  .sort();

const byPack = new Map();
for (const f of units) {
  const u = require(path.join(__dirname, "gw", f));
  const list = byPack.get(u.pack) ?? [];
  list.push({ file: f, ...u });
  byPack.set(u.pack, list);
}

const isGw = (q) => typeof q.source === "string" && q.source.startsWith("개념완성");
for (const [pack, list] of byPack) {
  const file = path.join(dir, `${pack}.json`);
  const p = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const k of ["checks", "practice1", "practice2", "practice3"]) p[k] = p[k].filter((q) => !isGw(q));
  p.deep.questions = p.deep.questions.filter((q) => !isGw(q));
  for (const u of list) {
    p.checks.push(...(u.checks ?? []));
    p.practice1.push(...(u.practice1 ?? []));
    p.practice2.push(...(u.practice2 ?? []));
    p.practice3.push(...(u.practice3 ?? []));
    p.deep.questions.push(...(u.deep ?? []));
  }
  // 모양 확인: 객관식 정답 번호가 보기 안에, 빈 글 없음
  for (const k of ["checks", "practice1", "practice2", "practice3"])
    for (const q of [...p[k], ...(k === "practice3" ? p.deep.questions : [])]) {
      if (!q.prompt) throw new Error(`${pack} ${k} 빈 문제 ${q.source}`);
      if ((q.type === "choice" || q.type === "blank") && !(q.answer >= 0 && q.answer < q.choices.length)) throw new Error(`${pack} 정답 번호 밖 ${q.source}`);
      if (q.type !== "essay" && !q.explanation) throw new Error(`${pack} 해설 없음 ${q.source}`);
    }
  fs.writeFileSync(file, JSON.stringify(p, null, 2) + "\n");
  const n = (arr) => arr.filter(isGw).length;
  console.log(`social-${pack} ← ${list.map((u) => u.file).join(", ")} | 개념완성: checks ${n(p.checks)} · p1 ${n(p.practice1)} · p2 ${n(p.practice2)} · p3 ${n(p.practice3)} · deep ${n(p.deep.questions)} | 전체 checks ${p.checks.length} p1 ${p.practice1.length} p2 ${p.practice2.length} p3 ${p.practice3.length} deep ${p.deep.questions.length}`);
}

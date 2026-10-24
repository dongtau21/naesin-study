// 과학 팩 생성 공통 (01~03강부터): 정답·해설은 764제(완자 기출픽 통합과학2) 정답과 해설 글자에서 문항 번호로 가져온다.
// 정답지 글자: node tools/packs/pg.mjs "materials-in/과학/완자기출픽고등통합과학2(22개정)_정답.pdf" 1 999 <ans.txt>
const fs = require("fs");
const path = require("path");
const { loadKey, tidy: tidy0 } = require("./soc-key.cjs");
const CIRC = "①②③④⑤⑥⑦⑧";
/** 정답지 글자는 "…이다.④ …"처럼 붙어 나오기도 해서 보기 번호마다 줄을 바꾼다 */
const tidy = (t) =>
  tidy0(t)
    .replace(/([^\n\s•])(?=[①-⑧]\s)/g, "$1\n• ")
    .replace(/([^\n\s•])(?=[ㄱ-ㅎ]\.\s)/g, "$1\n• ");

function sciLib(keyTxt) {
  const key = loadKey(keyTxt);
  const no = (n) => String(n).padStart(3, "0");
  const K = (n) => `764제 ${no(n)}`;
  const ansOf = (n) => {
    const a = key.ans[no(n)];
    if (!a || !a.length) throw new Error(`정답 없음 ${n}`);
    return a;
  };
  /** 객관식 (정답은 정답지에서) */
  const Q = (n, prompt, choices, extra) => {
    const a = ansOf(n);
    if (a.length !== 1) throw new Error(`정답 여러 개 ${n}`);
    return { type: "choice", prompt, choices, answer: a[0], explanation: `정답 ${CIRC[a[0]]} ${choices[a[0]]}${extra ? `\n• ${extra}` : ""}\n• ${tidy(key.text[no(n)])}`, source: K(n) };
  };
  /** '모두 고르면' → 보기마다 OX. asksWrong = 옳지 않은 것을 고르는 문항 */
  const MULTI = (n, stem, items, asksWrong) => {
    const a = ansOf(n);
    return items.map((t, i) => {
      const truth = asksWrong ? !a.includes(i) : a.includes(i);
      return { type: "ox", prompt: `${i === 0 ? `[${K(n)} — ${stem}] ` : `[${K(n)}] `}${CIRC[i]} ${t}`, answer: truth, explanation: `${truth ? "○" : "✗"} (정답지: ${a.map((x) => CIRC[x]).join(", ")})\n• ${tidy(key.text[no(n)])}`, source: `${K(n)} ${CIRC[i]}` };
    });
  };
  /** 빈출 자료 보기 OX (⑴⑵… 정답은 직접, 해설은 정답지 글) */
  const SUB = "⑴⑵⑶⑷⑸⑹⑺⑻";
  const OXSET = (n, stem, items) =>
    items.map(([t, a, e], i) => ({ type: "ox", prompt: `${i === 0 ? `[${K(n)} — ${stem}] ` : `[${K(n)}] `}${t}`, answer: a, explanation: `${a ? "○" : "✗"} ${e}`, source: `${K(n)} ${SUB[i]}` }));
  const E = (n, prompt, rubric) => ({ type: "essay", prompt, rubric, model: tidy(key.text[no(n)]), source: K(n) });
  const TEXT = (n, t) => (key.text[no(n)] = typeof t === "function" ? t(key.text[no(n)] ?? "") : t);
  const L = (section, heading, text, meaning, cloze, extra = {}) => ({ section, ...(heading ? { heading } : {}), text, meaning, cloze, ...extra });

  function write(repo, file, p, hard = []) {
    const H = hard.map(K);
    for (const k of ["practice1", "practice2", "practice3"]) {
      p.deep.questions.push(...p[k].filter((q) => H.includes(q.source)));
      p[k] = p[k].filter((q) => !H.includes(q.source));
    }
    const dir = path.join(repo, "web/content/packs/science");
    fs.writeFileSync(path.join(dir, file), JSON.stringify(p, null, 2) + "\n");
    console.log(p.id, "lines", p.lines.length, "checks", p.checks.length, "p1", p.practice1.length, "p2", p.practice2.length, "p3", p.practice3.length, "deep", p.deep.questions.length);
  }
  return { Q, MULTI, OXSET, E, TEXT, L, K, write, CIRC };
}

const G5 = ["ㄱ", "ㄴ", "ㄱ, ㄷ", "ㄴ, ㄷ", "ㄱ, ㄴ, ㄷ"];
const H5 = ["ㄱ", "ㄷ", "ㄱ, ㄴ", "ㄴ, ㄷ", "ㄱ, ㄴ, ㄷ"];
const B5 = ["ㄱ", "ㄴ", "ㄷ", "ㄱ, ㄴ", "ㄴ, ㄷ"];
module.exports = { sciLib, G5, H5, B5 };

// 사회 팩 생성 공통: 정답·해설은 완자 정답과 해설(soc-key.cjs)에서 문항 번호로 가져온다.
const fs = require("fs");
const path = require("path");
const { loadKey, tidy, CIRC } = require("./soc-key.cjs");

function socLib(keyTxt) {
  const key = loadKey(keyTxt);
  const no = (n) => String(n).padStart(3, "0");
  const K = (n) => `완자 ${no(n)}`;
  const ansOf = (n) => {
    const a = key.ans[no(n)];
    if (!a || !a.length) throw new Error(`정답 없음 ${n}`);
    return a;
  };
  /** 객관식 (fix = 교재 오타 등으로 보기 문구를 고친 경우 해설 앞에 붙일 말) */
  const Q = (n, prompt, choices, fix) => {
    const a = ansOf(n);
    if (a.length !== 1) throw new Error(`정답 여러 개 ${n}`);
    return { type: "choice", prompt, choices, answer: a[0], explanation: `정답 ${CIRC[a[0]]} ${choices[a[0]]}${fix ? `\n• ${fix}` : ""}\n• ${tidy(key.text[no(n)])}`, source: K(n) };
  };
  /** 여러 개 고르기 → 보기마다 OX. asksWrong = '옳지 않은 것을 모두' 문항 */
  const MULTI = (n, stem, items, asksWrong) => {
    const a = ansOf(n);
    return items.map((t, i) => {
      const truth = asksWrong ? !a.includes(i) : a.includes(i);
      return { type: "ox", prompt: `${i === 0 ? `[${K(n)} — ${stem}] ` : `[${K(n)}] `}${CIRC[i]} ${t}`, answer: truth, explanation: `${truth ? "○" : "✗"} (정답지: ${a.map((x) => CIRC[x]).join(", ")})\n• ${tidy(key.text[no(n)])}`, source: `${K(n)} ${CIRC[i]}` };
    });
  };
  const E = (n, prompt, rubric) => ({ type: "essay", prompt, rubric, model: tidy(key.text[no(n)]), source: K(n) });
  /** 개념 확인 빈칸: 같은 묶음의 답들을 보기로 */
  const BLANK = (n, sentence, choices, a) => ({ type: "choice", prompt: `[개념 확인] 빈칸에 들어갈 알맞은 말은? ${sentence}`, choices, answer: a, explanation: `정답 ${CIRC[a]} ${choices[a]}.`, source: K(n) });
  /** 개념 확인 '밑줄 친 부분을 옳게 고치시오' (전부 틀린 문장) */
  const FIX = (n, sentence, right) => ({ type: "ox", prompt: `[개념 확인 — 밑줄 친 부분이 옳은가?] ${sentence}`, answer: false, explanation: `✗ → ${right}`, source: K(n) });
  /** 정답지 글자가 섞여 나온 문항(쪽 순서가 뒤엉킨 PDF): 해설을 직접 넣거나 고친다 */
  const TEXT = (n, t) => (key.text[no(n)] = typeof t === "function" ? t(key.text[no(n)] ?? "") : t);
  const L = (section, heading, text, meaning, cloze, extra = {}) => ({ section, ...(heading ? { heading } : {}), text, meaning, cloze, ...extra });

  function write(repo, file, p, { hard = [], mid = [] } = {}) {
    const H = hard.map(K);
    const M = mid.map(K);
    p.practice2.push(...p.practice3.filter((q) => M.includes(q.source)));
    p.practice3 = p.practice3.filter((q) => !M.includes(q.source));
    for (const k of ["practice1", "practice2", "practice3"]) {
      p.deep.questions.push(...p[k].filter((q) => H.includes(q.source)));
      p[k] = p[k].filter((q) => !H.includes(q.source));
    }
    const dir = path.join(repo, "web/content/packs/social");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, file), JSON.stringify(p, null, 2) + "\n");
    console.log(p.id, "lines", p.lines.length, "checks", p.checks.length, "p1", p.practice1.length, "p2", p.practice2.length, "p3", p.practice3.length, "deep", p.deep.questions.length);
  }
  return { Q, MULTI, E, BLANK, FIX, L, K, TEXT, write, CIRC };
}

const B4 = ["ㄱ, ㄴ", "ㄱ, ㄷ", "ㄴ, ㄷ", "ㄴ, ㄹ", "ㄷ, ㄹ"];
module.exports = { socLib, B4 };

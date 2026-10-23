// 완자 기출픽 통합사회2 정답과 해설(txt.mjs로 뽑은 글자)에서 문항 번호별 정답·해설을 꺼낸다.
// node tools/packs/txt.mjs "materials-in/사회/완자기출픽 고등통합사회2(22개정)_정답과해설.pdf" <out.txt>
const fs = require("fs");

const CIRC = "①②③④⑤⑥⑦";

function loadKey(txtPath) {
  const raw = fs.readFileSync(txtPath, "utf8");
  // 쪽이 두 번씩 나오는 PDF라 처음 나온 것만 쓴다
  // 줄 끝 빈칸은 남겨 둔다: 빈칸이 없으면 낱말이 다음 줄로 이어지는 것
  const lines = raw.split(/\n/).map((l) => l.replace(/\r$/, "")).filter((l) => l.trim() && !/^=====/.test(l) && !/정답과\s+해설\s+\d+$/.test(l) && !/^\d+\s+정답과/.test(l) && !/^Ⅰ\.|^Ⅱ\.|^Ⅳ\.|^Ⅴ\./.test(l));
  // 강 제목(같은 줄이 두 번 연달아)과 강 번호("06")가 해설 사이에 끼어든다 → 뺀다
  for (let i = lines.length - 1; i >= 0; i--) {
    const t = lines[i].trim();
    // 강 번호 바로 앞 줄 = 강 제목 (문장이 아님)
    if (/^\d{2}$/.test(t) && i > 0 && lines[i - 1].trim().length < 30 && !/[.다]$/.test(lines[i - 1].trim())) {
      lines.splice(i - 1, 2);
      i--;
      continue;
    }
    if (/^\d{2}$/.test(t) || (t.length > 4 && (t === lines[i + 1]?.trim() || t === lines[i - 1]?.trim()))) lines.splice(i, 1);
  }
  const ans = {};
  for (const l of lines)
    for (const m of l.matchAll(/(?:^|\s)(\d{3})\s+((?:[①-⑦](?:,\s*)?)+)(?=\s|$)/g)) if (!ans[m[1]]) ans[m[1]] = [...m[2]].filter((c) => CIRC.includes(c)).map((c) => CIRC.indexOf(c));
  const text = {};
  let cur = null;
  let buf = [];
  const flush = () => {
    if (cur && !text[cur]) text[cur] = buf.join("").replace(/\s+/g, " ").trim();
    buf = [];
  };
  for (const l of lines) {
    if (/^\d{3}\s+해설 참조/.test(l)) continue; // 정답 목록 줄
    const m = l.match(/^(\d{3})(?:\s+(.*))?$/);
    // 정답 목록 줄("054 ⑤")은 해설 시작이 아님
    if (m && !/^(?:[①-⑦](?:,\s*)?)+$/.test((m[2] ?? "").trim()) && !/^\d{3}\s+\S+\s+\d{3}\s/.test(l)) {
      flush();
      cur = m[1];
      if (m[2]) buf.push(m[2]);
      continue;
    }
    if (/개념\s*보충|^필수 기출|^난이도별|^개념 확인 문제|^\d+쪽/.test(l)) {
      flush();
      cur = null;
      continue;
    }
    if (cur) buf.push(l);
  }
  flush();
  return { ans, text };
}

/** "바로알기 |" 를 줄바꿈 + 불릿으로, 너무 긴 해설은 그대로 둔다(원문). */
function tidy(t) {
  return (t ?? "")
    .replace(/모범\s*답안/g, "")
    .replace(/‘’/g, "‘○’") // 정답지 PDF에서 ○ 글자가 빠짐
    .replace(/\s*바로알기\s*\|\s*/g, "\n• 바로알기: ")
    .replace(/(\S)\s+(?=[ㄱ-ㅎ]\.\s)/g, "$1\n• ")
    .replace(/([^,\s])\s+(?=[①-⑦]\s)/g, "$1\n• ")
    .trim();
}

module.exports = { loadKey, tidy, CIRC };

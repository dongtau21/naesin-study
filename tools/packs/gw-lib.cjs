// EBS 개념완성 통합사회2 → 사회 팩에 문제 더하기 (pack-progress "문제집 2권 반영").
// 책은 스캔본: materials-in/사회/ilide.info-2--pr_2e89645….pdf (264쪽, 책 쪽 = PDF 쪽, 정답과 해설 N쪽 = PDF 184+N쪽).
// 중단원 하나 = gw/<대단원-중단원>.cjs 하나 (원문 그대로 + 정답 + 해설: 정답 찾기 · 오답 피하기를 보기마다).
// 넣는 곳: 개념 체크 → checks(이해 확인) · 기본 문제 → practice1 · 서술형 → practice2 · 1등급 도전 → deep
//          대단원 종합 → practice2 · 수능 유형 → practice3
// 다시 돌려도 같음: 그 팩의 "개념완성" 문제를 지우고 다시 넣는다. make-soc-XX.cjs를 다시 돌리면 이것도 다시 돌릴 것.
const CIRC = ["①", "②", "③", "④", "⑤"];

function gwLib(unit) {
  const tag = (sec, n) => `개념완성 ${unit} ${sec} ${typeof n === "number" ? String(n).padStart(2, "0") : n}`;
  const lines = (xs) => xs.filter(Boolean).join("\n");
  /** 개념 체크 O/X — page = 본문 쪽, n = ①~⑮ 번호 */
  const OX = (page, n, text, answer, why) => ({ type: "ox", prompt: `[개념 체크] ${text}`, answer, explanation: `${answer ? "○" : "✗"} ${why}`, source: tag(`개념 체크 ${page}쪽`, n) });
  /** 개념 체크 — 적절한 말 고르기 / 빈칸 채우기 / <보기>에서 고르기 / 연결하기 (보기 중 하나) */
  const PICK = (page, n, kind, text, choices, answer, why) => ({
    type: "choice",
    prompt: `[개념 체크 · ${kind}] ${text}`,
    choices,
    answer,
    explanation: lines([`정답 ${CIRC[answer] ?? ""} ${choices[answer]}`, why && `• ${why}`]),
    source: tag(`개념 체크 ${page}쪽`, n),
  });
  /** 5지선다 (기본 · 1등급 도전 · 대단원 종합 · 수능 유형). ex = { find: 정답 찾기, items: [ㄱ~ㄹ 따지기 줄], wrong: {보기번호(1~5): 이유}, point: 시험 포인트 } */
  const MC = (sec, n, prompt, choices, answer1, ex) => ({
    type: "choice",
    prompt,
    choices,
    answer: answer1 - 1,
    explanation: lines([
      `정답 ${CIRC[answer1 - 1]} ${choices[answer1 - 1]}`,
      `• 왜: ${ex.find}`,
      ...(ex.items ?? []).map((t) => `• ${t}`),
      ...Object.entries(ex.wrong ?? {}).map(([k, t]) => `• ${CIRC[Number(k) - 1]} ✗ ${t}`),
      ex.point && `• 시험 포인트: ${ex.point}`,
    ]),
    source: tag(sec, n),
  });
  /** 서술형: rubric = [[채점 요소, 점수]], model = 예시 답안 */
  const ES = (n, prompt, rubric, model) => ({ type: "essay", prompt: `[서술형] ${prompt}`, rubric: rubric.map(([point, score]) => ({ point, score })), model, source: tag("서술형", n) });
  return { OX, PICK, MC, ES, CIRC };
}

/** ㄱㄴ 조합 보기 (5지) */
const B = {
  "ㄱㄴ ㄱㄷ ㄴㄷ ㄴㄹ ㄷㄹ": ["ㄱ, ㄴ", "ㄱ, ㄷ", "ㄴ, ㄷ", "ㄴ, ㄹ", "ㄷ, ㄹ"],
  "ㄱㄴ ㄱㄷ ㄴㄷ ㄴㄹ ㄱㄷㄹ": ["ㄱ, ㄴ", "ㄱ, ㄷ", "ㄴ, ㄷ", "ㄴ, ㄹ", "ㄱ, ㄷ, ㄹ"],
};
module.exports = { gwLib, B, CIRC };

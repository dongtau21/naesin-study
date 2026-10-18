// Question formats, validation of AI output, and the double-check comparison.

export type Choice = { type: "choice"; prompt: string; choices: string[]; answer: number };
export type Ox = { type: "ox"; prompt: string; answer: boolean };
export type Blank = { type: "blank"; prompt: string; choices: string[]; answer: number };
export type Essay = { type: "essay"; prompt: string; answer: { points: { point: string; score: number }[]; model: string } };
export type Question = (Choice | Ox | Blank | Essay) & { explanation: string; evidence: string; difficulty: 1 | 2 | 3 };

/** What generation makes per concept (8): enough for understand, fill and practice stones. */
export const GENERATION_MIX = [
  { type: "ox", difficulty: 1, count: 2, note: "개념 확인 OX" },
  { type: "choice", difficulty: 1, count: 2, note: "보기 3개" },
  { type: "blank", difficulty: 1, count: 2, note: "빈칸 하나(___) + 고를 낱말 3개" },
  { type: "choice", difficulty: 3, count: 1, note: "내신 심화, 보기 5개" },
  { type: "essay", difficulty: 3, count: 1, note: "서술형, 채점 기준 2~3개" },
] as const;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function options(v: unknown, sizes: number[]): string[] | null {
  if (!Array.isArray(v)) return null;
  const list = v.map((x) => text(x, 200));
  if (!sizes.includes(list.length) || list.some((x) => !x) || new Set(list).size !== list.length) return null;
  return list;
}

/** A clean question, or null if AI produced something unusable. */
export function validateQuestion(raw: unknown): Question | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const prompt = text(r.prompt, 1500);
  const evidence = text(r.evidence, 120);
  const explanation = text(r.explanation, 1000);
  const difficulty = r.difficulty;
  if (!prompt || !evidence || (difficulty !== 1 && difficulty !== 2 && difficulty !== 3)) return null;
  const common = { prompt, explanation, evidence, difficulty } as const;

  switch (r.type) {
    case "choice": {
      const choices = options(r.choices, [3, 5]);
      if (!choices || !Number.isInteger(r.answer) || (r.answer as number) < 0 || (r.answer as number) >= choices.length) return null;
      return { type: "choice", ...common, choices, answer: r.answer as number };
    }
    case "ox":
      return typeof r.answer === "boolean" ? { type: "ox", ...common, answer: r.answer } : null;
    case "blank": {
      const blanks = prompt.split("___").length - 1;
      const choices = options(r.choices, [3, 4]);
      if (blanks !== 1 || !choices || !Number.isInteger(r.answer) || (r.answer as number) < 0 || (r.answer as number) >= choices.length) return null;
      return { type: "blank", ...common, choices, answer: r.answer as number };
    }
    case "essay": {
      const a = r.answer as { points?: unknown; model?: unknown } | null;
      const points = Array.isArray(a?.points)
        ? (a!.points as { point?: unknown; score?: unknown }[])
            .map((p) => ({ point: text(p?.point, 120), score: Number(p?.score) }))
            .filter((p) => p.point && Number.isInteger(p.score) && p.score >= 1 && p.score <= 10)
        : [];
      // Kept short enough for the answer column (under 4 KB of Korean text).
      const model = text(a?.model, 400);
      if (points.length === 0 || points.length > 4 || !model) return null;
      return { type: "essay", ...common, answer: { points, model } };
    }
    default:
      return null;
  }
}

/** Double check: does the second model's answer match? Essays are judged by their points instead. */
export function agrees(q: { type: string; answer: unknown }, checker: unknown): boolean {
  if (q.type === "essay") return true;
  return checker === q.answer;
}

// ── Gemini schemas & prompts ─────────────────────────────────────────────────

export const QUESTIONS_SCHEMA = {
  type: "OBJECT",
  properties: {
    questions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          concept_n: { type: "INTEGER", description: "이 문제가 다루는 개념의 목록 번호(1부터)" },
          type: { type: "STRING", enum: ["choice", "ox", "blank", "essay"] },
          prompt: { type: "STRING" },
          choices: { type: "ARRAY", items: { type: "STRING" } },
          answer_index: { type: "INTEGER", description: "choice/blank 정답 번호(0부터)" },
          answer_bool: { type: "BOOLEAN", description: "ox 정답" },
          points: {
            type: "ARRAY",
            items: { type: "OBJECT", properties: { point: { type: "STRING" }, score: { type: "INTEGER" } }, required: ["point", "score"] },
          },
          model_answer: { type: "STRING" },
          explanation: { type: "STRING" },
          evidence: { type: "STRING", description: "근거 위치 (예: 82쪽 3번째 문단, 사진 2)" },
          difficulty: { type: "INTEGER" },
        },
        required: ["concept_n", "type", "prompt", "explanation", "evidence", "difficulty"],
      },
    },
  },
  required: ["questions"],
};

/** Gemini's flat shape → our Question shape (then validateQuestion). */
export function fromGenerated(g: Record<string, unknown>): unknown {
  const answer =
    g.type === "ox" ? g.answer_bool : g.type === "essay" ? { points: g.points, model: g.model_answer } : g.answer_index;
  return { ...g, answer };
}

export const CHECK_SCHEMA = {
  type: "OBJECT",
  properties: {
    answers: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { n: { type: "INTEGER" }, answer_index: { type: "INTEGER" }, answer_bool: { type: "BOOLEAN" } },
        required: ["n"],
      },
    },
  },
  required: ["answers"],
};

export const GENERATION_SYSTEM = `너는 한국 고등학교 내신 문제를 만드는 선생님이야.
- 주어진 개념과 자료(근거)에 실제로 있는 내용으로만 문제를 만들어. 근거(쪽·사진·문단)를 반드시 적어.
- 정답이 하나로 분명해야 해. 헷갈리는 표현, 지어낸 사실 금지.
- 해요체로, 고등학생 눈높이로 해설을 짧게.`;

export function generationPrompt(subject: string, concepts: { name: string; summary: string; evidence: string }[]) {
  const list = concepts.map((c, i) => `${i + 1}. ${c.name} — ${c.summary} (근거: ${c.evidence})`).join("\n");
  const mix = GENERATION_MIX.map((m) => `- ${m.type} 난이도${m.difficulty} ${m.count}개: ${m.note}`).join("\n");
  return `과목: ${subject}\n개념:\n${list}\n\n문제마다 concept_n에 개념 번호를 적어. 개념마다 아래 구성으로 문제를 만들어:\n${mix}\n영어는 빈칸을 본문 문장으로, 한국사·사회는 사료·인물·사건으로, 과학은 원리와 실험으로.`;
}

export const CHECK_SYSTEM = `너는 문제를 처음 보는 우수한 고등학생이야. 각 문제를 풀어서 답만 적어. choice/blank는 번호(0부터), ox는 true/false.`;

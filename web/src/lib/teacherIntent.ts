// "과학에 이 PDF랑 문제집 추가해줘" → which subject and what kind of material, guessed from the words
// (no AI call needed; the chat shows the guess as chips you can change before sending).
import { KIND_META, type MaterialKind } from "./materials";
import { SUBJECTS, type SubjectId } from "./setup";

const SUBJECT_WORDS: [SubjectId, RegExp][] = [
  ["english", /영어|english|본문|단어|문법/i],
  ["korean_history", /한국사|역사|국사/],
  ["social", /사회|통합사회|통사/],
  ["science", /과학|통합과학|통과|물리|화학|생명|생물|지구/],
];

const KIND_WORDS: [MaterialKind, RegExp][] = [
  ["past_exam", /기출|족보|작년\s*시험|시험지/],
  ["notice", /범위|공지|시험\s*일정/],
  ["workbook", /문제집|자습서|평가문제|프린트\s*문제/],
  ["textbook", /교과서/],
  ["notes", /필기|노트|판서|프린트|학습지/],
];

export function guessSubject(text: string, allowed: SubjectId[]): SubjectId | null {
  for (const [id, re] of SUBJECT_WORDS) if (allowed.includes(id) && re.test(text)) return id;
  return allowed.length === 1 ? allowed[0] : null;
}

/** What the files are: the words win; otherwise a PDF is a 문제집 and photos are 필기. Never a kind that can't take these files. */
export function guessKind(text: string, isPdf: boolean): MaterialKind {
  const fits = (k: MaterialKind) => KIND_META[k].accepts === "either" || KIND_META[k].accepts === (isPdf ? "pdf" : "photos");
  for (const [kind, re] of KIND_WORDS) if (re.test(text) && fits(kind)) return kind;
  return isPdf ? "workbook" : "notes";
}

export function kindsFor(isPdf: boolean): MaterialKind[] {
  return (Object.keys(KIND_META) as MaterialKind[]).filter((k) => KIND_META[k].accepts === "either" || KIND_META[k].accepts === (isPdf ? "pdf" : "photos"));
}

export function materialTitle(subject: SubjectId | null, kind: MaterialKind, now = new Date()) {
  const name = subject ? SUBJECTS.find((s) => s.id === subject)!.name : "";
  return `${name} ${KIND_META[kind].label} ${now.getMonth() + 1}/${now.getDate()}`.trim().slice(0, 60);
}

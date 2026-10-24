// 공부 팩 index (server only). Packs are imported statically so every function bundle carries them —
// no file tracing to get wrong on Vercel. Adding a pack = one import line here + the JSON in content/packs/.
import type { Pack, PackSubject } from "@/lib/packs";
import { packStages, packSteps } from "@/lib/packSteps";
import enL31 from "../../../content/packs/english/l3-1.json";
import enL32 from "../../../content/packs/english/l3-2.json";
import enL33 from "../../../content/packs/english/l3-3.json";
import enL41 from "../../../content/packs/english/l4-1.json";
import enL42 from "../../../content/packs/english/l4-2.json";
import enL43 from "../../../content/packs/english/l4-3.json";
import kh21 from "../../../content/packs/korean_history/2-1.json";
import kh22 from "../../../content/packs/korean_history/2-2.json";
import kh23 from "../../../content/packs/korean_history/2-3.json";
import kh24 from "../../../content/packs/korean_history/2-4.json";
import kh25 from "../../../content/packs/korean_history/2-5.json";
import kh26 from "../../../content/packs/korean_history/2-6.json";
import kh27 from "../../../content/packs/korean_history/2-7.json";
import kh31 from "../../../content/packs/korean_history/3-1.json";
import kh32 from "../../../content/packs/korean_history/3-2.json";
import kh33 from "../../../content/packs/korean_history/3-3.json";
import sci01 from "../../../content/packs/science/01.json";
import sci02 from "../../../content/packs/science/02.json";
import sci03 from "../../../content/packs/science/03.json";
import sci04 from "../../../content/packs/science/04.json";
import sci05 from "../../../content/packs/science/05.json";
import sci06 from "../../../content/packs/science/06.json";
import sci07 from "../../../content/packs/science/07.json";
import sci08 from "../../../content/packs/science/08.json";
import sci09 from "../../../content/packs/science/09.json";
import sci10 from "../../../content/packs/science/10.json";
import sci11 from "../../../content/packs/science/11.json";
import sci12 from "../../../content/packs/science/12.json";
import sci13 from "../../../content/packs/science/13.json";
import sci14 from "../../../content/packs/science/14.json";
import sci15 from "../../../content/packs/science/15.json";
import sci16 from "../../../content/packs/science/16.json";
import sci17 from "../../../content/packs/science/17.json";
import soc01 from "../../../content/packs/social/01.json";
import soc02 from "../../../content/packs/social/02.json";
import soc03 from "../../../content/packs/social/03.json";
import soc05 from "../../../content/packs/social/05.json";
import soc06 from "../../../content/packs/social/06.json";
import soc11 from "../../../content/packs/social/11.json";
import soc12 from "../../../content/packs/social/12.json";
import soc14 from "../../../content/packs/social/14.json";

const ALL = [enL31, enL32, enL33, enL41, enL42, enL43, kh21, kh22, kh23, kh24, kh25, kh26, kh27, kh31, kh32, kh33, sci04, sci05, sci06, sci07, sci08, sci09, sci10, sci11, sci12, sci13, sci14, sci15, sci16, sci17, sci01, sci02, sci03, soc01, soc02, soc03, soc05, soc06, soc11, soc12, soc14] as unknown as Pack[];

export type PackSummary = Pick<Pack, "id" | "subject" | "book" | "title" | "order" | "pages"> & { lines: number; questions: number; stages: { name: string; key: string; from: number; to: number }[] };

const count = (p: Pack) => p.checks.length + p.practice1.length + p.practice2.length + p.practice3.length + p.deep.questions.length;

/** Every pack, in the order school covers them. */
export function listPacks(subject?: PackSubject): PackSummary[] {
  return ALL.filter((p) => !subject || p.subject === subject)
    .sort((a, b) => a.order - b.order)
    .map((p) => ({ id: p.id, subject: p.subject, book: p.book, title: p.title, order: p.order, pages: p.pages, lines: p.lines.length, questions: count(p), stages: packStages(packSteps(p)) }));
}

export function getPack(id: string): Pack | null {
  return ALL.find((p) => p.id === id) ?? null;
}

/** The pack right before this one in the same subject (for "지난 범위 먼저 복습할까요?"). */
export function previousPack(id: string): PackSummary | null {
  const p = getPack(id);
  if (!p) return null;
  const same = listPacks(p.subject);
  const i = same.findIndex((x) => x.id === id);
  return i > 0 ? same[i - 1] : null;
}

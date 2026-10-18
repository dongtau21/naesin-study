// The whole exam range of one subject as one long Duolingo path: units of concepts, with today's stones placed on it.
import type { Stone } from "./planner";
import type { SubjectId } from "./setup";

export type ConceptState = "new" | "learning" | "known";
export type CourseConcept = {
  id: string;
  name: string;
  subject: SubjectId;
  /** same order as the planner: upload order of materials, then page/photo */
  order: number;
  state: ConceptState;
  material_id: string;
  material: string;
  page: number | null;
  photo: number | null;
  /** 쌤 강조 */
  emphasized?: boolean;
};

export type GroupState = "done" | "partial" | "locked";
export type PathNode =
  | { kind: "stone"; key: string; stone: Stone; index: number }
  | { kind: "group"; key: string; ids: string[]; names: string[]; state: GroupState; emphasized: boolean };
export type Unit = { key: string; title: string; sub: string; nodes: PathNode[]; known: number; total: number };

/** A long material is cut into units this size, so banners keep coming like Duolingo's. */
export const UNIT_SIZE = 8;
const GROUP_SIZE = 2;

function groupState(cs: CourseConcept[]): GroupState {
  if (cs.every((c) => c.state === "known")) return "done";
  return cs.some((c) => c.state !== "new") ? "partial" : "locked";
}

function range(cs: CourseConcept[]) {
  const pages = cs.map((c) => c.page).filter((p): p is number => p !== null);
  if (pages.length) {
    const [a, b] = [Math.min(...pages), Math.max(...pages)];
    return a === b ? `${a}쪽` : `${a}~${b}쪽`;
  }
  const photos = cs.map((c) => c.photo).filter((p): p is number => p !== null);
  if (!photos.length) return "";
  const [a, b] = [Math.min(...photos), Math.max(...photos)];
  return a === b ? `사진 ${a}` : `사진 ${a}~${b}`;
}

/** Units for one subject. `stones` is all of today's plan (indexes stay those of the plan). */
export function coursePath(concepts: CourseConcept[], stones: Stone[], subject: SubjectId): Unit[] {
  const mine = concepts.filter((c) => c.subject === subject).sort((a, b) => a.order - b.order);

  // today's stones, by the concepts they cover (one group of concepts → its stages in plan order)
  const todayOf = new Map<string, { stone: Stone; index: number }[]>();
  stones.forEach((stone, index) => {
    if (stone.subject !== subject) return;
    for (const id of stone.concept_ids) todayOf.set(id, [...(todayOf.get(id) ?? []), { stone, index }]);
  });

  // cut into units: per material, UNIT_SIZE concepts each
  const chunks: CourseConcept[][] = [];
  for (const c of mine) {
    const last = chunks[chunks.length - 1];
    if (last && last[0].material_id === c.material_id && last.length < UNIT_SIZE) last.push(c);
    else chunks.push([c]);
  }

  const placed = new Set<string>();
  const units = chunks.map((chunk): Unit => {
    const nodes: PathNode[] = [];
    let pair: CourseConcept[] = [];
    const flush = () => {
      if (!pair.length) return;
      nodes.push({ kind: "group", key: pair.map((c) => c.id).join(","), ids: pair.map((c) => c.id), names: pair.map((c) => c.name), state: groupState(pair), emphasized: pair.some((c) => c.emphasized) });
      pair = [];
    };
    for (const c of chunk) {
      const today = todayOf.get(c.id);
      if (today) {
        flush();
        for (const t of today) {
          if (placed.has(t.stone.id)) continue;
          placed.add(t.stone.id);
          nodes.push({ kind: "stone", key: t.stone.id, stone: t.stone, index: t.index });
        }
        continue;
      }
      pair.push(c);
      if (pair.length === GROUP_SIZE) flush();
    }
    flush();
    return {
      key: chunk[0].id,
      title: chunk[0].material,
      sub: [range(chunk), `개념 ${chunk.length}개`].filter(Boolean).join(" · "),
      nodes,
      known: chunk.filter((c) => c.state === "known").length,
      total: chunk.length,
    };
  });
  // a stone whose concepts aren't in the list (shouldn't happen) still shows, first
  const missing = stones.map((stone, index) => ({ stone, index })).filter((t) => t.stone.subject === subject && !placed.has(t.stone.id));
  if (missing.length)
    units.unshift({ key: "today", title: "오늘 할 것", sub: `돌 ${missing.length}개`, nodes: missing.map((t) => ({ kind: "stone", key: t.stone.id, ...t })), known: 0, total: 0 });
  return units;
}

/** Which subject the home path opens on: the one with the stone to do now, else the first. */
export function openingSubject(subjects: SubjectId[], stones: Stone[]): SubjectId | null {
  const now = stones.find((s) => s.status !== "done");
  if (now && subjects.includes(now.subject)) return now.subject;
  return subjects[0] ?? null;
}

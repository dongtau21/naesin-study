import type { StaticImageData } from "next/image";
import chiiCheer from "@/assets/buddies/chiikawa/cheer.png";
import chiiHappy from "@/assets/buddies/chiikawa/happy.png";
import chiiSad from "@/assets/buddies/chiikawa/sad.png";
import chiiThink from "@/assets/buddies/chiikawa/think.png";
import chiiWow from "@/assets/buddies/chiikawa/wow.png";
import hachiCheer from "@/assets/buddies/hachiware/cheer.png";
import hachiHappy from "@/assets/buddies/hachiware/happy.png";
import hachiThink from "@/assets/buddies/hachiware/think.png";
import hachiWow from "@/assets/buddies/hachiware/wow.png";
import momoCheer from "@/assets/buddies/momonga/cheer.png";
import momoHappy from "@/assets/buddies/momonga/happy.png";
import momoThink from "@/assets/buddies/momonga/think.png";
import momoWow from "@/assets/buddies/momonga/wow.png";
import usaCheer from "@/assets/buddies/usagi/cheer.png";
import usaHappy from "@/assets/buddies/usagi/happy.png";
import usaThink from "@/assets/buddies/usagi/think.png";
import usaWow from "@/assets/buddies/usagi/wow.png";

export type Mood = "happy" | "cheer" | "think" | "wow" | "sad";
export type BuddyId = "chiikawa" | "hachiware" | "usagi" | "momonga";
export type Moment = "pick" | "hello" | "start" | "survey" | "level" | "cheer";

/**
 * The friend who helps you study ("누가 도와줄까요?"), each talking like themselves (Chiikawa by Nagano):
 * - 치이카와: shy, cries easily, barely speaks — "후!", "와아…", "와ㅏ…ㅏ…" (Chiikawa lines need context from the screen)
 * - 하치와레: the chatty optimist who speaks for the others; "어떻게든 되라ー!!" (なんとかなれーッ)
 * - 우사기: fearless chaos; only shouts ("야하!", "우라!", "하아?", "후웅")
 * - 모몽가: spoiled and bossy, acts cute on purpose, "이~야 싫어 싫어" when things go wrong
 * Missing moods fall back to `happy`.
 */
export type Buddy = {
  id: BuddyId;
  name: string;
  /** one line under the name on the picker */
  blurb: string;
  pictures: Partial<Record<Mood, StaticImageData>> & { happy: StaticImageData };
  lines: Record<Moment, string>;
};

export const BUDDIES: Buddy[] = [
  {
    id: "chiikawa",
    name: "치이카와",
    blurb: "겁은 많아도 끝까지 해요",
    pictures: { happy: chiiHappy, cheer: chiiCheer, think: chiiThink, wow: chiiWow, sad: chiiSad },
    // barely talks: "후!", "와아…", crying "와ㅏ…ㅏ…"
    lines: {
      pick: "후…! (같이 해도 돼…?)",
      hello: "와아…!",
      start: "후!",
      survey: "와아…? (알려줄래…?)",
      level: "……! (이 과목은 어때…?)",
      cheer: "와ㅏ…ㅏ…!!",
    },
  },
  {
    id: "hachiware",
    name: "하치와레",
    blurb: "수다쟁이 긍정왕",
    pictures: { happy: hachiHappy, cheer: hachiCheer, think: hachiThink, wow: hachiWow },
    // the talker: "어떻게든 되라ー!!", "그거… 다정함이잖아"
    lines: {
      pick: "같이 하자! 어떻게든 될 거야~",
      hello: "왔구나! 오늘도 같이 하자~",
      start: "어떻게든 되라ー!!",
      survey: "딱 맞는 시작점, 같이 찾아보자!",
      level: "이 과목은 어때? 솔직하게 골라줘~",
      cheer: "해냈다!! 역시 너야~",
    },
  },
  {
    id: "usagi",
    name: "우사기",
    blurb: "무서운 게 없는 야생파",
    pictures: { happy: usaHappy, cheer: usaCheer, think: usaThink, wow: usaWow },
    // shouts only: "야하!", "우라!", "하아?", "후웅"
    lines: {
      pick: "야하!",
      hello: "야하!!",
      start: "우라!!",
      survey: "후웅…",
      level: "하아?",
      cheer: "우라라라!! 야하!",
    },
  },
  {
    id: "momonga",
    name: "모몽가",
    blurb: "제멋대로 귀염둥이",
    pictures: { happy: momoHappy, cheer: momoCheer, think: momoThink, wow: momoWow },
    // spoiled; turns away with "이~야 싫어 싫어"
    lines: {
      pick: "나! 나 골라! 아니면 싫어!",
      hello: "흥, 늦었잖아!",
      start: "공부 싫어 싫어… 그래도 할 거야!",
      survey: "빨리 알려줘! 빨리!",
      level: "이 과목 어때? 빨리 골라!",
      cheer: "봤지?! 다 내 덕분이야!",
    },
  },
];
export const DEFAULT_BUDDY: BuddyId = "hachiware";

export function isBuddyId(v: unknown): v is BuddyId {
  return v === "chiikawa" || v === "hachiware" || v === "usagi" || v === "momonga";
}

export function getBuddy(id: BuddyId | undefined): Buddy {
  return BUDDIES.find((b) => b.id === id) ?? BUDDIES.find((b) => b.id === DEFAULT_BUDDY)!;
}

export function buddyPicture(id: BuddyId | undefined, mood: Mood): StaticImageData {
  const buddy = getBuddy(id);
  return buddy.pictures[mood] ?? buddy.pictures.happy;
}

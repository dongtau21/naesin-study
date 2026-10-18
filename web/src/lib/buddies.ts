import type { StaticImageData } from "next/image";
import chiiHappy from "@/assets/buddies/chiikawa/happy.png";
import hachiCheer from "@/assets/buddies/hachiware/cheer.png";
import hachiHappy from "@/assets/buddies/hachiware/happy.png";
import hachiWow from "@/assets/buddies/hachiware/wow.png";
import momoCheer from "@/assets/buddies/momonga/cheer.png";
import momoHappy from "@/assets/buddies/momonga/happy.png";
import momoWow from "@/assets/buddies/momonga/wow.png";
import usaCheer from "@/assets/buddies/usagi/cheer.png";
import usaHappy from "@/assets/buddies/usagi/happy.png";

export type Mood = "happy" | "cheer" | "think" | "wow";
export type BuddyId = "chiikawa" | "hachiware" | "usagi" | "momonga";
export type Moment = "pick" | "hello" | "start" | "survey" | "level" | "cheer";

/**
 * The friend who helps you study ("누가 도와줄까요?"), each talking like themselves (Chiikawa by Nagano):
 * - 치이카와: shy, cries easily, barely speaks — short sounds ("와아…", "흐에…") but tries hard
 * - 하치와레: the chatty optimist who speaks for the others; "어떻게든 되라~!"
 * - 우사기: fearless chaos; mostly shouts ("우라!", "야하!", "하아?!")
 * - 모몽가: spoiled and bossy, demands praise ("칭찬해 줘!") and acts cute on purpose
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
    pictures: { happy: chiiHappy },
    lines: {
      pick: "와아…! 같이… 해도 돼…?",
      hello: "와아…! 돌아왔다…!",
      start: "할 수 있을까…? 해볼게…!",
      survey: "으… 조금만 알려줘…!",
      level: "이… 이 과목은… 어느 정도야…?",
      cheer: "와아…!! 했다…!",
    },
  },
  {
    id: "hachiware",
    name: "하치와레",
    blurb: "수다쟁이 긍정왕",
    pictures: { happy: hachiHappy, cheer: hachiCheer, wow: hachiWow },
    lines: {
      pick: "나랑 같이 하자! 어떻게든 될 거야~!",
      hello: "돌아왔구나! 오늘도 어떻게든 되라~!",
      start: "좋아, 우리라면 할 수 있어!",
      survey: "가장 알맞은 시작점을 같이 찾아보자!",
      level: "이 과목은 지금 어느 정도야?",
      cheer: "봐봐, 됐잖아! 역시 최고야!",
    },
  },
  {
    id: "usagi",
    name: "우사기",
    blurb: "무서운 게 없는 야생파",
    pictures: { happy: usaHappy, cheer: usaCheer },
    lines: {
      pick: "우라!! 야하!",
      hello: "야하! 왔냐!",
      start: "우라!! 가보자고!",
      survey: "후으응~ 알려줘 봐!",
      level: "하아?! 이 과목 어떤데!",
      cheer: "야하!! 우라라라!",
    },
  },
  {
    id: "momonga",
    name: "모몽가",
    blurb: "칭찬받고 싶은 귀염둥이",
    pictures: { happy: momoHappy, cheer: momoCheer, wow: momoWow },
    lines: {
      pick: "나 골라! 나 제일 귀엽잖아!",
      hello: "왜 이제 와! 칭찬해 줘!",
      start: "공부하면 나 칭찬해 주는 거다?",
      survey: "흥, 너에 대해 알려줘! 빨리!",
      level: "이 과목 잘해? 못해? 솔직하게!",
      cheer: "봤지? 다 내 덕분이야! 칭찬해!",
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

import { describe, expect, it } from "vitest";
import { groundedIn } from "@/lib/reading";

const page = "광합성은 식물의 엽록체에서 빛에너지를 이용하여 이산화 탄소와 물로 포도당을 합성하고 산소를 방출하는 과정이다. 명반응은 틸라코이드 막에서 일어난다.";

describe("groundedIn (환각 방지)", () => {
  it("keeps a concept the pages really explain", () => {
    expect(groundedIn({ name: "광합성", summary: "엽록체에서 빛에너지로 포도당을 합성하고 산소를 방출" }, page)).toBe(true);
    expect(groundedIn({ name: "명반응", summary: "틸라코이드 막에서 일어남" }, page)).toBe(true);
  });

  it("drops a made-up concept or one whose explanation isn't on the page", () => {
    expect(groundedIn({ name: "세포 분열", summary: "염색체가 복제되어 두 딸세포로 나뉜다" }, page)).toBe(false);
    expect(groundedIn({ name: "광합성", summary: "미토콘드리아에서 포도당을 분해해 ATP를 얻는다" }, page)).toBe(false);
  });

  it("is not fooled by spacing differences in the extracted text", () => {
    expect(groundedIn({ name: "이산화탄소", summary: "광합성 재료" }, page)).toBe(true);
  });
});

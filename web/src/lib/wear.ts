"use client";

// 상점에서 끼운 꾸미기 (앱을 열 때 PrefsLoader가 한 번 알려 줌): 완주 축하 효과·소리. 화면은 읽기만.
import { setSoundPack } from "./sound";
import type { ShopPrefs } from "./shop";

let current: ShopPrefs["wear"] = {};

export function setWear(w: ShopPrefs["wear"]) {
  current = w;
  setSoundPack(w.sound);
}
export const getWear = () => current;

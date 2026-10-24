import { PageFrame } from "@/components/PageFrame";
import { ShopScreen } from "./ShopScreen";

/** 상점: 공부해서 모은 💎로 휴식권·부스터·칭호·불꽃 색·완주 축하·소리·카드 배경 (홈 위 💎에서) */
export default function ShopPage() {
  return (
    <PageFrame kind="pushed">
      <ShopScreen />
    </PageFrame>
  );
}

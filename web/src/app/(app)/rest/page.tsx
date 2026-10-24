import { PageFrame } from "@/components/PageFrame";
import { RestScreen } from "./RestScreen";

/** 휴식권 B: 밤 22:30 "오늘 0돌" 알림을 누르면 오는 곳 — 5분만 하기를 먼저 권하고, 정말 힘들면 휴식권 */
export default function RestPage() {
  return (
    <PageFrame kind="pushed">
      <RestScreen />
    </PageFrame>
  );
}

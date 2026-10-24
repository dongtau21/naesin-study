import { PageFrame } from "@/components/PageFrame";
import { TourScreen } from "./TourScreen";

/** 앱 둘러보기 (사용설명서 B): 처음 들어온 날 한 번 + 설정 → 사용설명서 */
export default function TourPage() {
  return (
    <PageFrame kind="pushed">
      <TourScreen />
    </PageFrame>
  );
}

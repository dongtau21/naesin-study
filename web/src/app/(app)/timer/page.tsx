import { PageFrame } from "@/components/PageFrame";
import { TimerScreen } from "./TimerScreen";

/** ⏱ 열품타식 공부 타이머 (친구 화면·홈에서 들어옴). */
export default function TimerPage() {
  return (
    <PageFrame kind="pushed">
      <TimerScreen />
    </PageFrame>
  );
}

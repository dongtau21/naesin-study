import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";

/** The question screen arrives with M4b; until then the current stone leads here. */
export default function LessonPage() {
  return (
    <PageFrame kind="pushed">
      <EmptyState
        art="lesson"
        title="문제 화면은 다음 업데이트에서 열려요"
        body="오늘 할 돌다리는 저장돼 있어요. 업데이트되면 바로 여기서 풀 수 있어요."
        action={{ label: "홈으로", href: "/", back: true }}
      />
    </PageFrame>
  );
}

import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";

export default function NotesPage() {
  return (
    <PageFrame kind="tab">
      <EmptyState title="아직 틀린 게 없어요" body="틀린 문제와 막힌 개념이 과목별로 모여요." action={{ label: "시험 등록하기", href: "/setup" }} />
    </PageFrame>
  );
}

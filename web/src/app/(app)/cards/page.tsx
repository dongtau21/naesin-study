import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";

export default function CardsPage() {
  return (
    <PageFrame kind="tab">
      <EmptyState title="아직 카드가 없어요" body="공부를 시작하면 외울 카드가 여기에 쌓여요." action={{ label: "시험 등록하기", href: "/setup" }} />
    </PageFrame>
  );
}

import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { dueCards } from "@/lib/server/cards";
import { apiUser } from "@/lib/server/session";
import { CardDeck } from "./CardDeck";

export default function CardsPage() {
  return (
    <PageFrame kind="tab">
      <Suspense fallback={<LoadingState />}>
        <WithCards />
      </Suspense>
    </PageFrame>
  );
}

async function WithCards() {
  const me = await apiUser();
  if (!me) return <CardDeck cards={[]} total={0} />;
  const { cards, total } = await dueCards(me);
  return <CardDeck cards={cards} total={total} />;
}

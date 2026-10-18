import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { groupBoard } from "@/lib/server/friends";
import { apiUser } from "@/lib/server/session";
import { FriendsScreen } from "./FriendsScreen";

export default function FriendsPage() {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithBoard />
      </Suspense>
    </PageFrame>
  );
}

async function WithBoard() {
  await connection();
  const me = await apiUser();
  if (!me) return <EmptyState title="다시 로그인해 주세요" action={{ label: "로그인", href: "/login" }} />;
  const board = await groupBoard(me);
  if (!board) return <EmptyState title="친구 화면 준비 중이에요" body="관리자가 SQL 0018을 실행하면 열려요." action={{ label: "돌아가기", href: "/", back: true }} />;
  return <FriendsScreen board={board} />;
}

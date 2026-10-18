import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { wrongNotes } from "@/lib/server/lesson";
import { apiUser } from "@/lib/server/session";
import { NotesList } from "./NotesList";

export default function NotesPage() {
  return (
    <PageFrame kind="tab">
      <Suspense fallback={<LoadingState />}>
        <WithNotes />
      </Suspense>
    </PageFrame>
  );
}

async function WithNotes() {
  const me = await apiUser();
  return <NotesList notes={me ? await wrongNotes(me) : []} />;
}

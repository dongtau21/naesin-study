import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { wrongNotes } from "@/lib/server/lesson";
import { packWrongs } from "@/lib/server/packProgress";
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
  if (!me) return <NotesList notes={[]} packs={[]} />;
  const [notes, packs] = await Promise.all([wrongNotes(me), packWrongs(me)]);
  return <NotesList notes={notes} packs={packs} />;
}

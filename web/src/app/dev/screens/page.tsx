import { notFound } from "next/navigation";
import { Suspense } from "react";
import { listPacks } from "@/lib/server/packs";
import { Gallery } from "./Gallery";

/** Development-only gallery: real components with sample data, for screen-size checks without logging in. */
export default function ScreensPage({ searchParams }: PageProps<"/dev/screens">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={null}>
      <Pick searchParams={searchParams} />
    </Suspense>
  );
}

async function Pick({ searchParams }: Pick<PageProps<"/dev/screens">, "searchParams">) {
  const { s } = await searchParams;
  return <Gallery name={typeof s === "string" ? s : "home-empty"} packs={s === "home-packs" || s === "home-plan-new" || s === "plan-screen" || (typeof s === "string" && s.startsWith("plan-")) ? listPacks() : []} />;
}

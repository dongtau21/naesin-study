"use client";

import { ErrorState } from "@/components/states/ErrorState";

export default function AppError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100dvh", maxWidth: 560, margin: "0 auto" }}>
      <ErrorState onRetry={() => retry()} />
    </div>
  );
}

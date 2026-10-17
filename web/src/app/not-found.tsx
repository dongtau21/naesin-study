import { EmptyState } from "@/components/states/EmptyState";

export default function NotFound() {
  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "var(--app-h, 100dvh)", maxWidth: 560, margin: "0 auto" }}>
      <EmptyState title="없는 화면이에요" body="주소가 바뀌었거나 지워진 화면이에요." action={{ label: "홈으로", href: "/", back: true }} />
    </div>
  );
}

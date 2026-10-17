import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "경성을 명문고로",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}

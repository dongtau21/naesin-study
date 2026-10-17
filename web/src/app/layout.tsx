import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/static/pretendard-dynamic-subset.css";
import "./globals.css";
import "./transitions.css";
import { Splash } from "@/components/Splash";
import { UpdateWatch } from "@/components/UpdateWatch";

export const metadata: Metadata = {
  title: "경성을 명문고로",
  description: "AI가 오늘 할 공부를 정해줘요.",
  appleWebApp: { capable: true, title: "경성을 명문고로", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#FFFFFF",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>
        {children}
        <Splash />
        <UpdateWatch />
      </body>
    </html>
  );
}

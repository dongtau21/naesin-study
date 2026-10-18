import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/static/pretendard-dynamic-subset.css";
import "./globals.css";
import "./transitions.css";
import { AppHeight, APP_HEIGHT_SCRIPT } from "@/components/AppHeight";
import { PressFeedback } from "@/components/PressFeedback";
import { Splash } from "@/components/Splash";
import { UpdateWatch } from "@/components/UpdateWatch";

export const metadata: Metadata = {
  title: "경성을 명문고로",
  description: "AI가 오늘 할 공부를 정해줘요.",
  appleWebApp: { capable: true, title: "경성을 명문고로", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icons/favicon-32.png", sizes: "32x32" }, { url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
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
    // The head script sets --app-h on <html> before React loads; that attribute differs by design.
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* Before first paint, so screens never start a little too tall. */}
        <script dangerouslySetInnerHTML={{ __html: APP_HEIGHT_SCRIPT }} />
      </head>
      <body>
        <AppHeight />
        <div className="app-scroll">{children}</div>
        <div className="status-band" aria-hidden="true" />
        <Splash />
        <UpdateWatch />
        <PressFeedback />
      </body>
    </html>
  );
}

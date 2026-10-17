import type { ReactNode } from "react";
import { AppChrome } from "@/components/AppChrome";
import { StatusWatch } from "@/components/StatusWatch";
import { OfflineCover } from "@/components/states/OfflineCover";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <AppChrome />
      <StatusWatch />
      <OfflineCover />
    </>
  );
}

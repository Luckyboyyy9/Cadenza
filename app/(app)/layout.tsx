import * as React from "react";
import { AppNavShell } from "@/components/pwa/app-nav-shell";

export default function AppGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppNavShell>{children}</AppNavShell>;
}

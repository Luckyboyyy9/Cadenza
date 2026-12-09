"use client";

import * as React from "react";
import { usePwa } from "@/components/pwa/pwa-provider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { resolvedShell } = usePwa();

  return (
    <main
      className={`mx-auto min-h-dvh w-full px-4 pt-[max(1.25rem,env(safe-area-inset-top))] transition-[max-width] duration-200 ${
        resolvedShell === "web" ? "max-w-4xl pb-28 md:pb-12" : "max-w-xl pb-32"
      }`}
    >
      {children}
    </main>
  );
}

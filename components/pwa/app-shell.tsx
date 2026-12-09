"use client";

import * as React from "react";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-5xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28 sm:px-6 md:pt-4 md:pb-14">
      {children}
    </main>
  );
}

"use client";

import * as React from "react";
import { domAnimation, LazyMotion } from "framer-motion";
import { BottomNav } from "@/components/ui/bottom-nav";
import { QuickActionSheet } from "@/components/ui/quick-action-sheet";
import { TopNav } from "@/components/ui/top-nav";

export function AppNavShell({ children }: { children: React.ReactNode }) {
  const [quickActionOpen, setQuickActionOpen] = React.useState(false);

  return (
    <LazyMotion features={domAnimation}>
      <TopNav />
      {children}
      <BottomNav onCenterAction={() => setQuickActionOpen(true)} />
      <QuickActionSheet
        open={quickActionOpen}
        onOpenChange={setQuickActionOpen}
      />
    </LazyMotion>
  );
}

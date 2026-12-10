"use client";

import { Toaster as Sonner, toast } from "sonner";

export function Toaster() {
  return (
    <Sonner
      theme="system"
      position="bottom-center"
      offset={{ bottom: 112 }}
      mobileOffset={{ bottom: 112 }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group flex w-full min-h-[48px] items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-foreground font-sans shadow-[var(--shadow-elevated)]",
          title: "font-semibold text-sm text-foreground",
          description: "text-muted text-xs",
          actionButton:
            "ml-auto rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary",
          cancelButton:
            "rounded-xl bg-surface-2 px-3 py-1.5 text-xs font-semibold text-foreground",
        },
      }}
    />
  );
}

export { toast };

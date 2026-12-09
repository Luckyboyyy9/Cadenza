"use client";

import { Toaster as Sonner, toast } from "sonner";

export function Toaster() {
  return (
    <Sonner
      theme="system"
      position="bottom-center"
      offset={{ bottom: 96 }}
      mobileOffset={{ bottom: 96 }}
      toastOptions={{
        classNames: {
          toast:
            "group bg-surface border border-muted/20 text-foreground font-sans shadow-lg rounded-2xl flex items-center p-4 min-h-[44px]",
          title: "font-semibold text-sm",
          description: "text-muted text-sm",
          actionButton:
            "bg-primary text-ink px-4 py-2 rounded-full font-semibold",
          cancelButton: "bg-muted/10 text-foreground px-4 py-2 rounded-full",
        },
      }}
    />
  );
}

export { toast };

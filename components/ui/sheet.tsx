"use client";

import * as React from "react";
import { Drawer as VaulDrawer } from "vaul";

export function Sheet({
  open,
  onOpenChange,
  trigger,
  children,
  title,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <VaulDrawer.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <VaulDrawer.Trigger asChild>{trigger}</VaulDrawer.Trigger>}
      <VaulDrawer.Portal>
        <VaulDrawer.Overlay className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm" />
        <VaulDrawer.Content
          aria-modal="true"
          className="fixed right-0 bottom-0 left-0 z-50 mt-24 flex h-[96%] max-h-[96vh] flex-col rounded-t-[2rem] border-t border-muted/20 bg-surface focus-visible:outline-none"
        >
          <div className="mx-auto mt-4 mb-2 h-1.5 w-12 rounded-full bg-muted/30" />
          {title && (
            <VaulDrawer.Title className="sr-only">{title}</VaulDrawer.Title>
          )}
          <div className="flex-1 overflow-y-auto p-6">{children}</div>
        </VaulDrawer.Content>
      </VaulDrawer.Portal>
    </VaulDrawer.Root>
  );
}

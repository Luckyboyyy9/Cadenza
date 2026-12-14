"use client";

import * as React from "react";
import { Drawer as VaulDrawer } from "vaul";

const SheetPortalContext = React.createContext<HTMLDivElement | null>(null);

/**
 * Allows portaled overlays (DatePicker, CustomDropdown) inside a Sheet
 * to mount within VaulDrawer.Content so Radix FocusScope and modal
 * pointer-event locks do not block clicks or search typing.
 */
export function useSheetPortalContainer() {
  return React.useContext(SheetPortalContext);
}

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
  const [portalHost, setPortalHost] = React.useState<HTMLDivElement | null>(
    null,
  );

  return (
    <VaulDrawer.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <VaulDrawer.Trigger asChild>{trigger}</VaulDrawer.Trigger>}
      <VaulDrawer.Portal>
        <VaulDrawer.Overlay className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm" />
        <VaulDrawer.Content
          aria-modal="true"
          className="fixed right-0 bottom-0 left-0 z-50 mx-auto mt-24 flex h-[92%] max-h-[92vh] w-full max-w-2xl flex-col rounded-t-[2rem] border-x border-t border-border bg-surface shadow-[var(--shadow-elevated)] focus-visible:outline-none"
        >
          <SheetPortalContext.Provider value={portalHost}>
            <div className="mx-auto mt-4 mb-2 h-1.5 w-12 rounded-full bg-muted/30" />
            {title && (
              <VaulDrawer.Title className="sr-only">{title}</VaulDrawer.Title>
            )}
            <div className="flex-1 overflow-y-auto p-6">{children}</div>
            <div
              ref={setPortalHost}
              data-vaul-no-drag=""
              className="pointer-events-none absolute inset-0 z-[70]"
            />
          </SheetPortalContext.Provider>
        </VaulDrawer.Content>
      </VaulDrawer.Portal>
    </VaulDrawer.Root>
  );
}

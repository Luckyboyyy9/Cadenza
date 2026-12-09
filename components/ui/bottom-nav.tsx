"use client";

import * as React from "react";
import Link from "next/link";
import { Home, Calendar, Activity, User } from "lucide-react";
import { usePwa } from "@/components/pwa/pwa-provider";

export function BottomNav({ activePath = "/today" }: { activePath?: string }) {
  const { resolvedShell } = usePwa();
  const items = [
    { label: "Hari Ini", path: "/today", icon: Home },
    { label: "Rencana", path: "/plan", icon: Calendar },
    { label: "Progres", path: "/progress", icon: Activity },
    { label: "Profil", path: "/profile", icon: User },
  ];

  return (
    <nav
      className={`fixed right-0 bottom-0 left-0 z-50 border-t border-border bg-surface/92 pb-[env(safe-area-inset-bottom,16px)] backdrop-blur-md ${
        resolvedShell === "web" ? "md:hidden" : ""
      }`}
      aria-label="Navigasi Utama"
    >
      <div className="mx-auto grid h-16 max-w-xl grid-cols-4 items-center gap-1 px-3">
        {items.map((item) => {
          const isActive = activePath === item.path;
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              href={item.path}
              className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:outline-none ${
                isActive
                  ? "bg-primary text-on-primary shadow-sm"
                  : "text-muted hover:bg-surface-2 hover:text-foreground"
              }`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon className="h-5 w-5" strokeWidth={isActive ? 2.25 : 2} />
              <span className="font-sans text-[10px] font-semibold">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

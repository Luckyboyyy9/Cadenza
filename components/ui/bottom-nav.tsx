import * as React from "react";
import Link from "next/link";
import { Home, Calendar, Activity, User } from "lucide-react";

export function BottomNav({ activePath = "/today" }: { activePath?: string }) {
  const items = [
    { label: "Hari Ini", path: "/today", icon: Home },
    { label: "Rencana", path: "/plan", icon: Calendar },
    { label: "Progres", path: "/progress", icon: Activity },
    { label: "Profil", path: "/profile", icon: User },
  ];

  return (
    <nav
      className="fixed right-0 bottom-0 left-0 z-50 border-t border-muted/20 bg-surface/90 pb-[env(safe-area-inset-bottom,24px)] backdrop-blur-xl"
      aria-label="Navigasi Utama"
    >
      <div className="flex h-16 items-center justify-around px-4">
        {items.map((item) => {
          const isActive = activePath === item.path;
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              href={item.path}
              className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-full px-3 py-1 transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:outline-none ${
                isActive
                  ? "border border-ink/20 bg-primary text-ink shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon
                className="h-6 w-6"
                strokeWidth={isActive ? 2.5 : 2}
                /* Use Ink border for primary filled icon in light mode via specific CSS if it were filled, 
                   but these are stroke icons. For strict adherence, we just use currentColor. */
              />
              <span className="font-sans text-[10px] font-medium">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGroup, m, useReducedMotion } from "framer-motion";
import { Activity, Calendar, Home, type LucideIcon, User } from "lucide-react";
import {
  isCadenzaNavActive,
  NAV_ICON_SPRING,
  NAV_INDICATOR_SPRING,
  REDUCED_MOTION_TRANSITION,
} from "@/lib/ui/nav-motion";

const NAV_ITEMS = [
  { label: "Hari Ini", href: "/today", icon: Home },
  { label: "Rencana", href: "/plan", icon: Calendar },
  { label: "Progres", href: "/progress", icon: Activity },
  { label: "Profil", href: "/profile", icon: User },
] as const;

interface BottomNavProps {
  activePath?: string;
}

export function BottomNav({ activePath }: BottomNavProps) {
  const pathname = usePathname();
  const currentPath = pathname || activePath || "/today";
  const shouldReduceMotion = useReducedMotion();

  const pillTransition = shouldReduceMotion
    ? REDUCED_MOTION_TRANSITION
    : NAV_INDICATOR_SPRING;
  const iconTransition = shouldReduceMotion
    ? REDUCED_MOTION_TRANSITION
    : NAV_ICON_SPRING;

  const renderNavItem = (item: {
    readonly label: string;
    readonly href: string;
    readonly icon: LucideIcon;
  }) => {
    const active = isCadenzaNavActive(currentPath, item.href);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        onClick={() => {
          if (currentPath === item.href) {
            window.scrollTo({
              top: 0,
              behavior: shouldReduceMotion ? "instant" : "smooth",
            });
          }
        }}
        className={`cadenza-bottom-nav-item focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
          active ? "is-active" : ""
        }`}
      >
        <m.div
          className="cadenza-bottom-nav-icon"
          animate={
            shouldReduceMotion ? undefined : { scale: active ? 1.05 : 1 }
          }
          transition={iconTransition}
        >
          {active ? (
            <m.span
              layoutId="bottom-nav-active-pill"
              aria-hidden="true"
              transition={pillTransition}
              className="cadenza-bottom-nav-active-pill"
            />
          ) : null}
          <span className="relative z-10 flex items-center justify-center">
            <Icon
              className="h-5 w-5"
              strokeWidth={active ? 2.25 : 2}
              aria-hidden="true"
            />
          </span>
        </m.div>
        <span
          className={`font-sans text-[10.5px] leading-tight tracking-tight whitespace-nowrap ${
            active ? "font-bold" : "font-semibold"
          }`}
        >
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <div className="cadenza-bottom-nav-wrapper">
      <div className="cadenza-bottom-nav-dock">
        <LayoutGroup id="cadenza-mobile-bottom-nav">
          <nav className="cadenza-bottom-nav" aria-label="Navigasi Ponsel">
            {NAV_ITEMS.map(renderNavItem)}
          </nav>
        </LayoutGroup>
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGroup, m, useReducedMotion } from "framer-motion";
import {
  Activity,
  Calendar,
  Home,
  type LucideIcon,
  Plus,
  User,
} from "lucide-react";
import {
  isCadenzaNavActive,
  NAV_ICON_SPRING,
  NAV_INDICATOR_SPRING,
  REDUCED_MOTION_TRANSITION,
} from "@/lib/ui/nav-motion";

const LEFT_NAV_ITEMS = [
  { label: "Hari Ini", href: "/today", icon: Home },
  { label: "Rencana", href: "/plan", icon: Calendar },
] as const;

const RIGHT_NAV_ITEMS = [
  { label: "Progres", href: "/progress", icon: Activity },
  { label: "Profil", href: "/profile", icon: User },
] as const;

interface BottomNavProps {
  activePath?: string;
  onCenterAction?: () => void;
}

export function BottomNav({ activePath, onCenterAction }: BottomNavProps) {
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
        {/* Continuous curved floating pill silhouette with center cradle */}
        <div className="cadenza-bottom-nav-surface" aria-hidden="true">
          <div className="cadenza-bottom-nav-wing is-left" />
          <svg
            className="cadenza-bottom-nav-cradle-svg"
            viewBox="0 0 116 64"
            width="116"
            height="64"
            preserveAspectRatio="none"
            focusable="false"
          >
            <path
              className="cadenza-bottom-nav-cradle-fill"
              d="M -1,0.5 L 0,0.5 C 22,0.5 25,40 58,40 C 91,40 94,0.5 116,0.5 L 117,0.5 L 117,63.5 L -1,63.5 Z"
            />
            <path
              className="cadenza-bottom-nav-cradle-stroke"
              d="M 0,0.5 C 22,0.5 25,40 58,40 C 91,40 94,0.5 116,0.5"
              fill="none"
            />
            <line
              className="cadenza-bottom-nav-cradle-stroke"
              x1="0"
              y1="63.5"
              x2="116"
              y2="63.5"
            />
          </svg>
          <div className="cadenza-bottom-nav-wing is-right" />
        </div>

        {/* Elevated Center Action Button nestled inside the curved cradle */}
        <button
          type="button"
          onClick={onCenterAction}
          aria-label="Catat atau Impor Lari Cepat"
          className="cadenza-bottom-nav-center-fab"
        >
          <Plus className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />
        </button>

        {/* 2 Left + Center Cradle Gap + 2 Right navigation slots */}
        <LayoutGroup id="cadenza-mobile-bottom-nav">
          <nav className="cadenza-bottom-nav" aria-label="Navigasi Ponsel">
            {LEFT_NAV_ITEMS.map(renderNavItem)}
            <div
              className="cadenza-bottom-nav-center-spacer"
              aria-hidden="true"
            />
            {RIGHT_NAV_ITEMS.map(renderNavItem)}
          </nav>
        </LayoutGroup>
      </div>
    </div>
  );
}

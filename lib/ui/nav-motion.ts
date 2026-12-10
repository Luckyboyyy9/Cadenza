export const NAV_INDICATOR_SPRING = {
  type: "spring" as const,
  stiffness: 460,
  damping: 34,
  mass: 0.78,
};

export const NAV_ICON_SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 32,
};

export const REDUCED_MOTION_TRANSITION = {
  duration: 0,
};

export const CADENZA_NAV_ITEMS = [
  { label: "Hari Ini", href: "/today" },
  { label: "Rencana", href: "/plan" },
  { label: "Progres", href: "/progress" },
  { label: "Profil", href: "/profile" },
] as const;

export function isCadenzaNavActive(pathname: string, href: string): boolean {
  if (href === "/today") {
    return pathname === "/today" || pathname.startsWith("/today/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

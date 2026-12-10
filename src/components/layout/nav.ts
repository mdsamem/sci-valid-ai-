import { FlaskConical, GitCompareArrows, GraduationCap, LayoutDashboard, Library, Settings } from "lucide-react";

export const APP_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/analyses/new", label: "New Analysis", icon: FlaskConical },
  { href: "/library", label: "My Library", icon: Library },
  { href: "/compare", label: "Compare", icon: GitCompareArrows },
  { href: "/thesis", label: "Temas de tesis", icon: GraduationCap },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function isActive(pathname: string, href: string) {
  if (href === "/analyses/new") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

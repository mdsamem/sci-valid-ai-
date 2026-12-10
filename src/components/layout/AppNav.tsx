"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { cn } from "@/lib/cn";
import { AccountSummary, SignOutButton, type Account } from "./AccountMenu";
import { APP_NAV, isActive } from "./nav";

/** Sidebar fija en ≥1024 px. */
export function Sidebar({ account }: { account: Account }) {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
      <div className="px-5 py-5">
        <Link href="/dashboard" aria-label="SCI·VALID AI — Dashboard">
          <Logo subtitle />
        </Link>
      </div>
      <div className="px-4">
        <Link
          href="/analyses/new"
          className="flex h-10 items-center justify-center gap-2 rounded-lg bg-brand-700 text-sm font-medium text-white hover:bg-brand-900"
        >
          <Plus className="size-4" aria-hidden /> New Analysis
        </Link>
      </div>
      <nav aria-label="Main" className="mt-6 flex-1 px-3">
        <ul className="space-y-1">
          {APP_NAV.filter((i) => i.href !== "/analyses/new").map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
                    active ? "bg-brand-50 text-brand-700" : "text-ink-muted hover:bg-canvas hover:text-ink",
                  )}
                >
                  <Icon className="size-4.5" aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="space-y-2 border-t border-line px-4 py-4">
        <AccountSummary account={account} />
        <SignOutButton />
      </div>
    </aside>
  );
}

/** Barra inferior en móvil/tablet (<1024 px). */
export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-6">
        {APP_NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          const primary = href === "/analyses/new";
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn("flex flex-col items-center gap-1 py-2 text-[11px] font-medium", active ? "text-brand-700" : "text-ink-muted")}
              >
                <span className={cn("grid place-items-center rounded-full", primary ? "size-9 -mt-4 bg-brand-700 text-white shadow" : "size-6")}>
                  <Icon className={primary ? "size-5" : "size-5"} aria-hidden />
                </span>
                {primary ? "New" : label.replace("My ", "").replace("Temas de tesis", "Tesis")}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function MobileTopbar({ account }: { account: Account }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
      <Link href="/dashboard" aria-label="SCI·VALID AI — Dashboard">
        <Logo />
      </Link>
      <div className="flex items-center gap-1">
        <span className="max-w-[9rem] truncate text-xs text-ink-muted" title={account.email}>{account.name}</span>
        <SignOutButton compact />
      </div>
    </header>
  );
}

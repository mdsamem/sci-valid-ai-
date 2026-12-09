"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export function ReportNav({ id, showPathology }: { id: string; showPathology: boolean }) {
  const pathname = usePathname();
  const base = `/analyses/${id}`;
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/statistics`, label: "Statistical Audit" },
    { href: `${base}/bias`, label: "Bias Detector" },
    { href: `${base}/claims`, label: "Claims vs Evidence" },
    ...(showPathology ? [{ href: `${base}/pathology`, label: "Pathology Review" }] : []),
    { href: `${base}/relevance`, label: "Global Relevance" },
  ];
  return (
    <nav aria-label="Report sections" className="-mx-4 mb-6 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1">
        {tabs.map((t) => {
          const active = pathname === t.href;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-block border-b-2 px-3 py-2.5 text-sm font-medium",
                  active ? "border-brand-600 text-brand-700" : "border-transparent text-ink-muted hover:text-ink",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { logout } from "@/lib/api/client";
import { cn } from "@/lib/cn";

export interface Account {
  name: string;
  email: string;
}

const initials = (name: string) =>
  name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

export function SignOutButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function onClick() {
    setBusy(true);
    try {
      await logout();
    } finally {
      // Aunque falle la red, se vuelve al login; la sesión caduca sola.
      router.replace("/login");
      router.refresh();
    }
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={cn(
        "inline-flex items-center gap-2 rounded-lg text-sm font-medium text-ink-muted hover:bg-canvas hover:text-ink disabled:opacity-50",
        compact ? "size-10 justify-center" : "px-3 py-2",
      )}
      aria-label={compact ? "Sign out" : undefined}
    >
      <LogOut className="size-4" aria-hidden />
      {!compact && (busy ? "Signing out…" : "Sign out")}
    </button>
  );
}

export function AccountSummary({ account }: { account: Account }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700" aria-hidden>
        {initials(account.name)}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-ink">{account.name}</p>
        <p className="truncate text-xs text-ink-muted">{account.email}</p>
      </div>
    </div>
  );
}

import { headers } from "next/headers";
import { MobileNav, MobileTopbar, Sidebar } from "@/components/layout/AppNav";
import { requireUser } from "@/server/auth/current-user";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") ?? undefined;
  const user = await requireUser(path);
  const account = { name: user.name ?? user.email, email: user.email };
  return (
    <div className="min-h-dvh">
      <Sidebar account={account} />
      <MobileTopbar account={account} />
      <main id="main" className="pb-24 lg:pb-10 lg:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</div>
      </main>
      <MobileNav />
    </div>
  );
}

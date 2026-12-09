import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/Logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-brand-900 p-10 text-white lg:flex">
        <Link href="/" aria-label="SCI·VALID AI — Home" className="w-fit rounded-lg bg-white px-3 py-2"><Logo /></Link>
        <div>
          <p className="font-display text-3xl font-semibold leading-tight">Analyze. Validate.<br />Understand the Evidence.</p>
          <p className="mt-4 max-w-md text-brand-200">AI-assisted critical appraisal of scientific evidence, structured by study design.</p>
        </div>
        <p className="flex items-center gap-2 text-sm text-brand-200">
          <ShieldCheck className="size-4" aria-hidden /> Your papers are private to your account.
        </p>
      </aside>
      <main id="main" className="flex flex-col px-4 py-8 sm:px-8">
        <Link href="/" aria-label="SCI·VALID AI — Home" className="mb-10 w-fit lg:hidden"><Logo /></Link>
        <div className="mx-auto w-full max-w-sm flex-1 content-center">{children}</div>
      </main>
    </div>
  );
}

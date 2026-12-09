import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/AuthForms";
import { getCurrentUser } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <>
      <h1 className="font-display text-2xl font-semibold text-ink">Create your account</h1>
      <p className="mb-6 mt-1 text-sm text-ink-muted">For physicians and researchers appraising scientific evidence.</p>
      <RegisterForm />
    </>
  );
}

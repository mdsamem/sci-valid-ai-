"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui";
import { Alert, Field, describedBy, inputClass } from "@/components/ui/form";
import { ApiError, loginWithPassword, registerAccount } from "@/lib/api/client";
import { fieldErrors, loginSchema, registerSchema } from "@/lib/validation/auth";
import { safeNextPath } from "@/lib/safe-redirect";

type Errors = Record<string, string>;
type Status = { kind: "idle" } | { kind: "submitting" } | { kind: "error"; message: string; notImplemented: boolean } | { kind: "success" };

function formObject(e: FormEvent<HTMLFormElement>) {
  const fd = new FormData(e.currentTarget);
  const obj: Record<string, unknown> = Object.fromEntries(fd.entries());
  return obj;
}

function focusFirstError(form: HTMLFormElement, errors: Errors) {
  const first = Object.keys(errors)[0];
  if (first) (form.elements.namedItem(first) as HTMLElement | null)?.focus();
}

function PasswordInput({ id, name, autoComplete, error, hint }: { id: string; name: string; autoComplete: string; error?: string; hint?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} name={name} type={show ? "text" : "password"} autoComplete={autoComplete} className={`${inputClass} pr-11`} {...describedBy(id, error, hint)} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center text-ink-muted hover:text-ink"
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
      >
        {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </div>
  );
}

function StatusAlert({ status }: { status: Status }) {
  if (status.kind !== "error") return null;
  return (
    <Alert tone={status.notImplemented ? "warn" : "risk"} title={status.notImplemented ? "Not available yet" : "Something went wrong"}>
      {status.message}
    </Alert>
  );
}

async function run(action: () => Promise<unknown>, setStatus: (s: Status) => void, onSuccess: () => void) {
  setStatus({ kind: "submitting" });
  try {
    await action();
    setStatus({ kind: "success" });
    onSuccess();
  } catch (e) {
    const err = e instanceof ApiError ? e : new ApiError("Unexpected error. Please try again.", 0);
    setStatus({ kind: "error", message: err.message, notImplemented: err.code === "not_implemented" });
  }
}

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = loginSchema.safeParse(formObject(e));
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error);
      setErrors(errs);
      return focusFirstError(e.currentTarget, errs);
    }
    setErrors({});
    await run(() => loginWithPassword(parsed.data), setStatus, () => {
      router.replace(safeNextPath(next));
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label="Sign in">
      <StatusAlert status={status} />
      <Field id="email" label="Email" error={errors.email}>
        <input id="email" name="email" type="email" autoComplete="email" inputMode="email" className={inputClass} {...describedBy("email", errors.email)} />
      </Field>
      <Field id="password" label="Password" error={errors.password}>
        <PasswordInput id="password" name="password" autoComplete="current-password" error={errors.password} />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={status.kind === "submitting" || status.kind === "success"}>
        {status.kind === "submitting" || status.kind === "success" ? "Signing in…" : "Sign in"}
      </Button>
      <p className="text-center text-sm text-ink-muted">
        New to SCI·VALID AI? <Link href="/register" className="font-medium text-brand-600 hover:underline">Create an account</Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = formObject(e);
    const parsed = registerSchema.safeParse({ ...raw, acceptTerms: raw.acceptTerms === "on" });
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error);
      setErrors(errs);
      return focusFirstError(e.currentTarget, errs);
    }
    setErrors({});
    await run(() => registerAccount(parsed.data), setStatus, () => {
      router.replace("/dashboard");
      router.refresh();
    });
  }

  const pwHint = "At least 10 characters, with letters and numbers.";
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label="Create account">
      <StatusAlert status={status} />
      <Field id="name" label="Full name" error={errors.name}>
        <input id="name" name="name" autoComplete="name" className={inputClass} {...describedBy("name", errors.name)} />
      </Field>
      <Field id="email" label="Email" error={errors.email}>
        <input id="email" name="email" type="email" autoComplete="email" inputMode="email" className={inputClass} {...describedBy("email", errors.email)} />
      </Field>
      <Field id="institution" label="Institution" optional error={errors.institution}>
        <input id="institution" name="institution" autoComplete="organization" className={inputClass} {...describedBy("institution", errors.institution)} />
      </Field>
      <Field id="password" label="Password" hint={pwHint} error={errors.password}>
        <PasswordInput id="password" name="password" autoComplete="new-password" error={errors.password} hint={pwHint} />
      </Field>
      <Field id="confirmPassword" label="Confirm password" error={errors.confirmPassword}>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" error={errors.confirmPassword} />
      </Field>
      <div className="space-y-1">
        <label className="flex items-start gap-2 text-sm text-ink">
          <input name="acceptTerms" type="checkbox" className="mt-0.5 size-4 accent-brand-700" {...describedBy("acceptTerms", errors.acceptTerms)} />
          <span>I understand SCI·VALID AI is decision support and does not replace expert critical appraisal.</span>
        </label>
        {errors.acceptTerms && <p id="acceptTerms-error" className="text-sm text-risk">{errors.acceptTerms}</p>}
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={status.kind === "submitting" || status.kind === "success"}>
        {status.kind === "submitting" || status.kind === "success" ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-center text-sm text-ink-muted">
        Already have an account? <Link href="/login" className="font-medium text-brand-600 hover:underline">Sign in</Link>
      </p>
    </form>
  );
}

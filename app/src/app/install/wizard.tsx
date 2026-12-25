"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { CircleCheck, CircleX, Database, Globe, ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { runInstall, testDatabase, type InstallResult } from "./actions";

export interface Requirement {
  label: string;
  ok: boolean;
  required: boolean;
}

const STEPS = ["Requirements", "Database", "Site & admin"] as const;

export function InstallWizard({ requirements }: { requirements: Requirement[]; sqliteSupported?: boolean }) {
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<InstallResult | null>(null);
  const [dbOk, setDbOk] = useState(false);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [siteUrl, setSiteUrl] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSiteUrl((current) => current || window.location.origin);
  }, []);
  const requirementsMet = requirements.every((r) => r.ok || !r.required);

  function run(action: (fd: FormData) => Promise<InstallResult>, onOk?: () => void) {
    if (!formRef.current) return;
    if (!formRef.current.reportValidity()) return;
    const fd = new FormData(formRef.current);
    startTransition(async () => {
      const r = await action(fd);
      setResult(r);
      if (r.ok) onOk?.();
    });
  }

  if (done) {
    return (
      <Card>
        <div className="py-6 text-center">
          <CircleCheck className="mx-auto size-14 text-primary" aria-hidden />
          <h2 className="mt-5 text-2xl font-bold">Installation complete</h2>
          <p className="mx-auto mt-2 max-w-md text-muted">
            Your site is ready. Sign in with the admin account you just created to configure payments, email and appearance.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/admin" className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white">
              Open the admin panel
            </Link>
            <Link href="/" className="inline-flex h-10 items-center rounded-lg border border-line px-4 text-sm font-medium">
              View the site
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <form ref={formRef} onSubmit={(e) => e.preventDefault()} noValidate={false}>
      <ol className="mb-6 flex gap-2" aria-label="Installation steps">
        {STEPS.map((label, i) => (
          <li
            key={label}
            aria-current={i === step ? "step" : undefined}
            className={cn(
              "flex flex-1 items-center gap-2 rounded-lg border px-3 py-2 text-sm",
              i === step ? "border-primary bg-surface font-semibold" : i < step ? "border-line bg-surface text-muted" : "border-line text-muted",
            )}
          >
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold",
                i <= step ? "bg-primary text-white" : "bg-line text-muted",
              )}
            >
              {i + 1}
            </span>
            <span className="truncate">{label}</span>
          </li>
        ))}
      </ol>

      <div hidden={step !== 0}>
        <Card title="Server requirements" icon={<ShieldCheck className="size-5" />}>
          <ul className="space-y-3">
            {requirements.map((r) => (
              <li key={r.label} className="flex items-center gap-3 text-sm">
                {r.ok ? (
                  <CircleCheck className="size-5 shrink-0 text-primary" aria-label="Passed" />
                ) : (
                  <CircleX className={cn("size-5 shrink-0", r.required ? "text-red-600" : "text-amber-500")} aria-label="Failed" />
                )}
                <span>
                  {r.label}
                  {!r.required ? <span className="text-muted"> (optional)</span> : null}
                </span>
              </li>
            ))}
          </ul>
          {!requirementsMet ? (
            <Alert tone="error" className="mt-5">
              Fix the failed requirements and reload this page. See the documentation for help.
            </Alert>
          ) : null}
          <div className="mt-6 flex justify-end">
            <Button disabled={!requirementsMet} onClick={() => setStep(1)}>
              Continue
            </Button>
          </div>
        </Card>
      </div>

      <div hidden={step !== 1}>
        <Card title="Database (MongoDB)" icon={<Database className="size-5" />}>
          <input type="hidden" name="driver" value="mongodb" />
          <Alert tone="info" className="mb-5">
            This app uses <strong>MongoDB only</strong>. MySQL and SQLite support have been removed.
          </Alert>
          <div className="grid gap-4">
            <Field
              label="MongoDB connection URI"
              htmlFor="uri"
              hint="Examples: mongodb://127.0.0.1:27017/growth-hub · mongodb+srv://user:pass@cluster.mongodb.net/growth-hub"
            >
              <Input
                id="uri"
                name="uri"
                placeholder="mongodb://127.0.0.1:27017/growth-hub"
                required={step === 1}
                autoComplete="off"
                onChange={() => setDbOk(false)}
              />
            </Field>
            <Field label="Database name (optional)" htmlFor="database" hint="Overrides the database name in the URI path if set.">
              <Input id="database" name="database" placeholder="growth-hub" onChange={() => setDbOk(false)} />
            </Field>
          </div>
          {result && step === 1 ? (
            <Alert tone={result.ok ? "success" : "error"} className="mt-5">
              {result.message}
            </Alert>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-between gap-3">
            <Button variant="ghost" onClick={() => setStep(0)}>
              Back
            </Button>
            <div className="flex gap-3">
              <Button variant="outline" disabled={pending} onClick={() => run(testDatabase, () => setDbOk(true))}>
                {pending ? "Testing…" : "Test connection"}
              </Button>
              <Button
                disabled={!dbOk || pending}
                onClick={() => {
                  setResult(null);
                  setStep(2);
                }}
              >
                Continue
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <div hidden={step !== 2}>
        <Card title="Site and administrator" icon={<Globe className="size-5" />}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Site name" htmlFor="site_name">
              <Input id="site_name" name="site_name" defaultValue="Growth Hub" required={step === 2} maxLength={80} />
            </Field>
            <Field label="Site URL" htmlFor="site_url" hint="Used in emails, sitemaps and payment redirects.">
              <Input
                id="site_url"
                name="site_url"
                type="url"
                required={step === 2}
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
              />
            </Field>
            <Field label="Admin name" htmlFor="admin_name">
              <Input id="admin_name" name="admin_name" required={step === 2} autoComplete="name" />
            </Field>
            <Field label="Admin email" htmlFor="admin_email">
              <Input id="admin_email" name="admin_email" type="email" required={step === 2} autoComplete="email" />
            </Field>
            <Field label="Admin password" htmlFor="admin_password" className="sm:col-span-2" hint="At least 8 characters.">
              <Input id="admin_password" name="admin_password" type="password" required={step === 2} minLength={8} autoComplete="new-password" />
            </Field>
          </div>
          {result && step === 2 ? (
            <Alert tone={result.ok ? "success" : "error"} className="mt-5">
              {result.message}
            </Alert>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-between gap-3">
            <Button variant="ghost" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button disabled={pending} onClick={() => run(runInstall, () => setDone(true))}>
              {pending ? "Installing…" : "Install"}
            </Button>
          </div>
        </Card>
      </div>
    </form>
  );
}

function Card({ title, icon, children }: { title?: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
      {title ? (
        <div className="mb-5 flex items-center gap-2 text-lg font-semibold">
          {icon}
          {title}
        </div>
      ) : null}
      {children}
    </div>
  );
}

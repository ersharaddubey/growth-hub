import type { Metadata } from "next";
import { PasswordForm, ProfileForm } from "@/components/site/account-forms";
import { Alert } from "@/components/ui/alert";
import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("account.title"), robots: { index: false } };
}

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ password?: string }> }) {
  const [user, query, t] = await Promise.all([requireUser("/account"), searchParams, getT()]);
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold">{t("account.title")}</h1>
      <p className="mt-1 text-muted">{t("account.signedInAs", { email: user.email })}</p>
      {query.password === "reset" ? <Alert tone="success" className="mt-6">{t("account.passwordReset")}</Alert> : null}
      <div className="mt-8 space-y-6">
        <section className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="mb-4 text-lg font-semibold">{t("account.profile")}</h2>
          <ProfileForm name={user.name} email={user.email} />
        </section>
        <section className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="mb-4 text-lg font-semibold">{t("account.passwordSection")}</h2>
          <PasswordForm />
        </section>
      </div>
    </div>
  );
}

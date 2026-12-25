import Link from "next/link";
import { CircleCheck, CircleDashed } from "lucide-react";
import { Card, EmptyState, PageHeader, StatCard, Table, Td } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { getDb, now, type PaymentDoc } from "@/lib/db";
import { periodRange } from "@/lib/periods";
import { mailConfigured } from "@/lib/mail";
import { enabledGateways } from "@/lib/payments";
import { getSettings } from "@/lib/settings";
import { countNoun, formatDate, formatMoney } from "@/lib/utils";

export const metadata = { title: "Dashboard" };

function daysAgoIso(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString();
}

function daysAgo(n: number): string {
  return daysAgoIso(n).slice(0, 10);
}

function monthStartIso(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

export default async function AdminDashboard() {
  const db = await getDb();
  const settings = await getSettings();
  const monthStart = monthStartIso();
  const last30 = periodRange(30);
  const since14 = daysAgo(13);

  const [users, newUsers, premium, revenueRows, published30, daily, topWorkspaces, workspaces, channels, recentUsers, recentPayments, pendingOffline, unread] =
    await Promise.all([
      db.users.countDocuments(),
      db.users.countDocuments({ created_at: { $gte: daysAgoIso(30) } }),
      db.users.countDocuments({ plan_id: { $ne: null }, plan_expires_at: { $gt: now() } }),
      db.payments
        .aggregate<{ total: number }>([
          { $match: { status: "paid", currency: settings.currency, created_at: { $gte: monthStart } } },
          { $group: { _id: null, total: { $sum: "$amount" } } },
        ])
        .toArray(),
      // Publications: one post_targets row per post and channel.
      db.post_targets.countDocuments({ status: "published", published_at: { $gte: `${last30.fromDay}T00:00:00.000Z` } }),
      db.post_targets.find({ status: "published", published_at: { $gte: `${since14}T00:00:00.000Z` } }).toArray(),
      db.channels
        .aggregate<{ id: number; name: string; email: string; total: number }>([
          { $match: { status: { $ne: "disconnected" } } },
          { $group: { _id: "$workspace_id", total: { $sum: 1 } } },
          { $lookup: { from: "workspaces", localField: "_id", foreignField: "id", as: "w" } },
          { $unwind: "$w" },
          { $lookup: { from: "users", localField: "w.owner_id", foreignField: "id", as: "u" } },
          { $unwind: "$u" },
          { $sort: { total: -1, _id: 1 } },
          { $limit: 8 },
          { $project: { _id: 0, id: "$_id", name: "$w.name", email: "$u.email", total: 1 } },
        ])
        .toArray(),
      db.workspaces.countDocuments(),
      db.channels.countDocuments({ status: { $ne: "disconnected" } }),
      db.users.find().sort({ id: -1 }).limit(6).toArray(),
      db.payments
        .aggregate<PaymentDoc & { email: string }>([
          { $sort: { id: -1 } },
          { $lookup: { from: "users", localField: "user_id", foreignField: "id", as: "u" } },
          { $unwind: "$u" },
          { $limit: 6 },
          { $addFields: { email: "$u.email" } },
        ])
        .toArray(),
      db.payments.countDocuments({ provider: "offline", status: "pending" }),
      db.contact_messages.countDocuments({ is_read: 0 }),
    ]);
  const revenue = revenueRows[0]?.total ?? 0;

  const byDay = new Map<string, number>();
  for (const row of daily) {
    const day = (row.published_at ?? "").slice(0, 10);
    if (day) byDay.set(day, (byDay.get(day) ?? 0) + 1);
  }
  const chart = Array.from({ length: 14 }, (_, i) => {
    const day = daysAgo(13 - i);
    return { day, value: byDay.get(day) ?? 0 };
  });
  const max = Math.max(1, ...chart.map((c) => c.value));

  const checklist = [
    // SITE_URL in the environment counts too (absoluteUrl() falls back to it).
    { done: Boolean(settings.site_url || process.env.SITE_URL?.trim()), label: "Set your site URL", href: "/admin/settings/general" },
    { done: Boolean(settings.logo) || settings.site_name !== "Growth Hub", label: "Add your brand name and logo", href: "/admin/settings/general" },
    { done: enabledGateways(settings).length > 0, label: "Connect a payment gateway", href: "/admin/settings/payments" },
    { done: mailConfigured(settings), label: "Configure email (SMTP)", href: "/admin/settings/email" },
    { done: channels > 0, label: "Connect your first social channel in the dashboard", href: "/dashboard" },
  ];
  const remaining = checklist.filter((c) => !c.done);

  return (
    <>
      <PageHeader title="Dashboard" description={`Overview of ${settings.site_name}.`} />

      {pendingOffline > 0 || unread > 0 ? (
        <div className="mb-6 flex flex-wrap gap-3">
          {pendingOffline > 0 ? (
            <Link href="/admin/payments?status=pending" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              {pendingOffline} bank transfer{pendingOffline > 1 ? "s" : ""} waiting for approval
            </Link>
          ) : null}
          {unread > 0 ? (
            <Link href="/admin/messages" className="rounded-lg border border-primary-line bg-primary-soft px-4 py-2 text-sm font-medium">
              {unread} unread message{unread > 1 ? "s" : ""}
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Users" value={users.toLocaleString("en-US")} hint={`${newUsers} joined in the last 30 days`} />
        <StatCard label="Active paid plans" value={premium.toLocaleString("en-US")} />
        <StatCard label="Revenue this month" value={formatMoney(revenue, settings.currency)} hint={`Payments in ${settings.currency}`} />
        <StatCard
          label="Posts published, 30 days"
          value={published30.toLocaleString("en-US")}
          hint={`${countNoun(workspaces, "workspace")}, ${countNoun(channels, "connected channel")}`}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Posts published, last 14 days">
          <div className="flex h-48 items-end gap-1.5" role="img" aria-label="Bar chart of posts published per day for the last 14 days">
            {chart.map((c) => (
              <div key={c.day} className="group flex h-full flex-1 flex-col justify-end" title={`${formatDate(c.day)}: ${countNoun(c.value, "post")}`}>
                <div
                  className="min-h-[2px] rounded-t bg-primary/80 transition-colors group-hover:bg-primary"
                  style={{ height: `${(c.value / max) * 100}%` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted">
            <span>{formatDate(chart[0].day)}</span>
            <span>Today</span>
          </div>
        </Card>

        {remaining.length ? (
          <Card title="Finish setting up">
            <ul className="space-y-1">
              {checklist.map((c) => (
                <li key={c.label}>
                  <Link href={c.href} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-paper">
                    {c.done ? (
                      <CircleCheck className="size-5 text-primary" aria-label="Done" />
                    ) : (
                      <CircleDashed className="size-5 text-muted" aria-label="To do" />
                    )}
                    <span className={c.done ? "text-muted line-through" : undefined}>{c.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Card title="Largest workspaces" padded={false}>
            <TopWorkspaces rows={topWorkspaces} />
          </Card>
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {remaining.length ? (
          <Card title="Largest workspaces" padded={false}>
            <TopWorkspaces rows={topWorkspaces} />
          </Card>
        ) : null}
        <Card title="Newest users" padded={false} actions={<Link href="/admin/users" className="text-sm text-primary hover:underline">View all</Link>}>
          {recentUsers.length ? (
            <Table minWidth={420}>
              <tbody>
                {recentUsers.map((u) => (
                  <tr key={u.id}>
                    <Td>
                      <Link href={`/admin/users/${u.id}`} className="font-medium hover:text-primary">
                        {u.name}
                      </Link>
                      <p className="text-xs text-muted">{u.email}</p>
                    </Td>
                    <Td className="text-right text-muted">{formatDate(u.created_at)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState title="No users yet" />
          )}
        </Card>
        <Card title="Latest payments" padded={false} actions={<Link href="/admin/payments" className="text-sm text-primary hover:underline">View all</Link>}>
          {recentPayments.length ? (
            <Table minWidth={420}>
              <tbody>
                {recentPayments.map((p) => (
                  <tr key={p.id}>
                    <Td>
                      <span className="font-medium tabular-nums">{formatMoney(p.amount, p.currency)}</span>
                      <p className="text-xs text-muted">{p.email}</p>
                    </Td>
                    <Td>
                      <Badge tone={p.status === "paid" ? "success" : p.status === "pending" ? "warning" : "danger"} className="capitalize">
                        {p.status}
                      </Badge>
                    </Td>
                    <Td className="text-right text-muted">{formatDate(p.created_at)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState title="No payments yet">Connect a payment gateway in Settings → Payments.</EmptyState>
          )}
        </Card>
      </div>
    </>
  );
}

function TopWorkspaces({ rows }: { rows: Array<{ id: number; name: string; email: string; total: number | string }> }) {
  if (!rows.length) return <EmptyState title="No channels yet">Workspaces appear here once customers connect social channels.</EmptyState>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
          <span className="min-w-0">
            <span className="block truncate font-medium">{r.name}</span>
            <span className="block truncate text-xs text-muted">{r.email}</span>
          </span>
          <span className="shrink-0 font-medium tabular-nums" title="Connected channels">
            {countNoun(Number(r.total), "channel")}
          </span>
        </li>
      ))}
    </ul>
  );
}

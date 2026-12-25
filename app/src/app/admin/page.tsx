import Link from "next/link";
import { Card, PageHeader, StatCard } from "@/components/admin/ui";
import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Dashboard" };

export default async function AdminDashboard() {
  const db = await getDb();
  const settings = await getSettings();
  const [workspaces, channels, posts, scheduled, published, failed, media] = await Promise.all([
    db.workspaces.countDocuments(),
    db.channels.countDocuments({ status: { $ne: "disconnected" } }),
    db.posts.countDocuments(),
    db.post_targets.countDocuments({ status: "scheduled" }),
    db.post_targets.countDocuments({ status: "published" }),
    db.post_targets.countDocuments({ status: "failed" }),
    db.media.countDocuments(),
  ]);
  return (
    <>
      <PageHeader title="Dashboard" description={`Your private social publishing workspace — ${settings.site_name}.`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Connected social accounts" value={channels.toLocaleString("en-US")} />
        <StatCard label="Posts created" value={posts.toLocaleString("en-US")} />
        <StatCard label="Scheduled publications" value={scheduled.toLocaleString("en-US")} />
        <StatCard label="Published" value={published.toLocaleString("en-US")} />
        <StatCard label="Failed publications" value={failed.toLocaleString("en-US")} />
        <StatCard label="Media files" value={media.toLocaleString("en-US")} />
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card title="Start working">
          <p className="text-sm text-muted">Connect your social accounts, prepare content and schedule posts from one place.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/dashboard" className="text-sm font-medium text-primary hover:underline">Open publishing dashboard</Link>
            <Link href="/admin/platforms" className="text-sm font-medium text-primary hover:underline">Configure platform apps</Link>
          </div>
        </Card>
        <Card title="System">
          <p className="text-sm text-muted">{workspaces.toLocaleString("en-US")} workspace(s) are configured. Check scheduler health and server details.</p>
          <Link href="/admin/system" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">Open system status</Link>
        </Card>
      </div>
    </>
  );
}

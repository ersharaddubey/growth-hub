import type { MetadataRoute } from "next";
import { getDb, now } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { absoluteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const settings = await getSettings();
  const db = await getDb();
  const [pages, posts] = await Promise.all([
    db.pages.find({ is_published: 1 }).toArray(),
    settings.blog_enabled ? db.blog_posts.find({ status: "published", published_at: { $lte: now() } }).sort({ published_at: -1 }).limit(5000).toArray() : Promise.resolve([]),
  ]);
  const url = (path: string) => absoluteUrl(settings, path);

  return [
    { url: url("/"), changeFrequency: "daily", priority: 1 },
    { url: url("/pricing"), changeFrequency: "monthly", priority: 0.8 },
    ...(settings.contact_enabled ? [{ url: url("/contact"), changeFrequency: "yearly" as const, priority: 0.3 }] : []),
    ...(posts.length ? [{ url: url("/blog"), changeFrequency: "weekly" as const, priority: 0.6 }] : []),
    ...posts.map((p) => ({ url: url(`/blog/${p.slug}`), lastModified: p.updated_at, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...pages.map((p) => ({ url: url(`/p/${p.slug}`), lastModified: p.updated_at, changeFrequency: "yearly" as const, priority: 0.3 })),
  ];
}

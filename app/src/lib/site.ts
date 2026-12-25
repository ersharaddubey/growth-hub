import "server-only";
import { cache } from "react";
import { getCurrentUser } from "./auth/session";
import { getDb } from "./db";
import { getEntitlements } from "./plans";
import { getSettings, type Settings } from "./settings";
import { getActiveLanguages, getLocale } from "./i18n/server";

/** Everything the public layout needs, loaded once per request. */
export const getSiteContext = cache(async () => {
  const [settings, user, locale] = await Promise.all([getSettings(), getCurrentUser(), getLocale()]);
  const [entitlements, footerPages, languages, hasPosts] = await Promise.all([
    getEntitlements(user),
    getDb().then((db) =>
      db.pages.find({ is_published: 1, show_in_footer: 1 }).sort({ id: 1 }).project<{ slug: string; title: string }>({ _id: 0, slug: 1, title: 1 }).toArray(),
    ),
    getActiveLanguages(),
    settings.blog_enabled
      ? getDb().then(async (db) => Boolean(await db.blog_posts.findOne({ status: "published", published_at: { $lte: new Date().toISOString() } })))
      : Promise.resolve(false),
  ]);
  return { settings, user, entitlements, footerPages, locale, languages, blogVisible: hasPosts };
});

export function absoluteUrl(settings: Settings, path = "/"): string {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "";
  const base = (settings.site_url || process.env.SITE_URL || vercel || "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export function uploadUrl(path: string): string {
  if (!path) return "";
  if (/^https?:\/\//.test(path) || path.startsWith("/")) return path;
  return `/uploads/${path}`;
}

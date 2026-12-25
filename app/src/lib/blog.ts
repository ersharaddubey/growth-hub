import "server-only";
import { getDb, now } from "./db";
import type { BlogPost as Post } from "./db/schema";
import { fillPlaceholders, getSettings } from "./settings";

export type PostSummary = Pick<Post, "id" | "slug" | "title" | "excerpt" | "cover_image" | "published_at" | "content">;

const SUMMARY_COLUMNS = ["id", "slug", "title", "excerpt", "cover_image", "published_at", "content"] as const;

/** `{site_name}`, `{site_email}` and `{year}` in the texts of articles are replaced, like on CMS pages. */
async function filled<T extends Partial<Pick<Post, "title" | "excerpt" | "content" | "meta_description">>>(rows: T[]): Promise<T[]> {
  const settings = await getSettings();
  const fill = (v: string | null | undefined) => (typeof v === "string" ? fillPlaceholders(v, settings) : v);
  return rows.map((r) => ({ ...r, title: fill(r.title), excerpt: fill(r.excerpt), content: fill(r.content), meta_description: fill(r.meta_description) }) as T);
}

/** Published posts whose publish date has passed, newest first. */
const published = () => ({ status: "published" as const, published_at: { $lte: now() } });
const SUMMARY = Object.fromEntries([["_id", 0], ...SUMMARY_COLUMNS.map((c) => [c, 1])]);

export async function getPublishedPosts(page = 1, perPage = 12): Promise<{ posts: PostSummary[]; total: number }> {
  const db = await getDb();
  const [rows, total] = await Promise.all([
    db.blog_posts.find(published()).sort({ published_at: -1 }).skip((page - 1) * perPage).limit(perPage).project<PostSummary>(SUMMARY).toArray(),
    db.blog_posts.countDocuments(published()),
  ]);
  return { posts: await filled(rows), total };
}

export async function getLatestPosts(limit: number, excludeId?: number): Promise<PostSummary[]> {
  const db = await getDb();
  const filter = excludeId === undefined ? published() : { ...published(), id: { $ne: excludeId } };
  const rows = await db.blog_posts.find(filter).sort({ published_at: -1 }).limit(limit).project<PostSummary>(SUMMARY).toArray();
  return filled(rows);
}

export async function getPublishedPost(slug: string): Promise<Post | undefined> {
  const db = await getDb();
  const row = await db.blog_posts.findOne({ ...published(), slug }, { projection: { _id: 0 } });
  return row ? (await filled([row]))[0] : undefined;
}

export async function countPostView(id: number): Promise<void> {
  const db = await getDb();
  await db.blog_posts.updateOne({ id }, { $inc: { views: 1 } });
}

/** Estimated reading time in minutes (at 220 words per minute). */
export function readingMinutes(markdown: string): number {
  const words = markdown.replace(/[#*_>`[\]()-]/g, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

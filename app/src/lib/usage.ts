import "server-only";
import { getDb } from "./db";
import { xLimit, type Entitlements } from "./plans";

/**
 * Monthly usage per account (usage_monthly, UTC month), always booked on the workspace OWNER:
 * - posts_scheduled: publications scheduled this month (one post on 3 channels = 3), the plan's
 *   max_scheduled_monthly quota. Counted once per post target when it is first scheduled
 *   (post_targets.quota_month), given back if it is removed before publishing in the same month.
 * - x_posts: of which on X (max_x_posts_monthly).
 * - ai_requests: AI assistant calls (the plan's max_ai_monthly).
 * Channels and members are limits on what exists, not on usage: see src/lib/channels.ts and
 * src/lib/workspaces.ts.
 *
 * Fully migrated to MongoDB native driver.
 */

export interface MonthlyUsage {
  postsScheduled: number;
  xPosts: number;
  aiRequests: number;
}

export type UsageCounter = keyof MonthlyUsage;

const COLUMN: Record<UsageCounter, "posts_scheduled" | "x_posts" | "ai_requests"> = {
  postsScheduled: "posts_scheduled",
  xPosts: "x_posts",
  aiRequests: "ai_requests",
};

/** "YYYY-MM" of an instant (UTC). */
export function usageMonth(at: Date | number = Date.now()): string {
  return new Date(at).toISOString().slice(0, 7);
}

export async function getUsage(userId: number, month = usageMonth()): Promise<MonthlyUsage> {
  const db = await getDb();
  const row = await db.usage_monthly.findOne({ user_id: userId, month });
  return {
    postsScheduled: Number(row?.posts_scheduled ?? 0),
    xPosts: Number(row?.x_posts ?? 0),
    aiRequests: Number(row?.ai_requests ?? 0),
  };
}

async function ensureRow(userId: number, month: string): Promise<void> {
  const db = await getDb();
  const exists = await db.usage_monthly.findOne({ user_id: userId, month }, { projection: { user_id: 1 } });
  if (exists) return;
  try {
    await db.usage_monthly.insertOne({
      user_id: userId,
      month,
      posts_scheduled: 0,
      x_posts: 0,
      ai_requests: 0,
    } as any);
  } catch {
    // Created by a concurrent request in the meantime.
  }
}

/** Add to this month's counters (creates the row on first use). Negative deltas are allowed (corrections, refunds); counters never go below 0. */
export async function incrementUsage(userId: number, delta: Partial<MonthlyUsage>, month = usageMonth()): Promise<void> {
  const entries = (Object.keys(COLUMN) as UsageCounter[])
    .map((k) => [COLUMN[k], Math.trunc(delta[k] ?? 0)] as const)
    .filter(([, n]) => n !== 0);
  if (!entries.length) return;
  await ensureRow(userId, month);
  const db = await getDb();

  const $inc: Record<string, number> = {};
  for (const [col, n] of entries) {
    $inc[col] = n;
  }

  // Use $inc, then clamp negatives to 0 with a second update if needed
  await db.usage_monthly.updateOne({ user_id: userId, month }, { $inc });

  // Clamp any negative counters to 0
  const after = await db.usage_monthly.findOne({ user_id: userId, month });
  if (!after) return;
  const $set: Record<string, number> = {};
  if ((after.posts_scheduled ?? 0) < 0) $set.posts_scheduled = 0;
  if ((after.x_posts ?? 0) < 0) $set.x_posts = 0;
  if ((after.ai_requests ?? 0) < 0) $set.ai_requests = 0;
  if (Object.keys($set).length) {
    await db.usage_monthly.updateOne({ user_id: userId, month }, { $set });
  }
}

export type ReserveResult = { ok: true } | { ok: false; reason: "posts" | "x"; used: number; limit: number };

/**
 * Books `posts` publications (`xPosts` of them on X) on the owner's monthly quota, atomically:
 * a single conditional UPDATE, so concurrent requests can't both take the last free post.
 * Nothing is booked when either quota would be exceeded.
 */
export async function reservePosts(
  ownerId: number,
  amount: { posts: number; xPosts: number },
  entitlements: Pick<Entitlements, "maxScheduledMonthly" | "maxXPostsMonthly">,
  month = usageMonth(),
): Promise<ReserveResult> {
  const posts = Math.max(0, Math.trunc(amount.posts));
  const xPosts = Math.max(0, Math.trunc(amount.xPosts));
  if (!posts && !xPosts) return { ok: true };
  const x = xLimit(entitlements.maxXPostsMonthly);
  if (xPosts && !x.allowed) return { ok: false, reason: "x", used: 0, limit: 0 };
  await ensureRow(ownerId, month);
  const db = await getDb();

  const filter: Record<string, unknown> = { user_id: ownerId, month };
  if (entitlements.maxScheduledMonthly > 0) {
    filter.posts_scheduled = { $lte: entitlements.maxScheduledMonthly - posts };
  }
  if (x.limit > 0) {
    filter.x_posts = { $lte: x.limit - xPosts };
  }

  const result = await db.usage_monthly.updateOne(filter, {
    $inc: { posts_scheduled: posts, x_posts: xPosts },
  });

  if (result.modifiedCount === 1) return { ok: true };

  const usage = await getUsage(ownerId, month);
  if (entitlements.maxScheduledMonthly > 0 && usage.postsScheduled + posts > entitlements.maxScheduledMonthly) {
    return { ok: false, reason: "posts", used: usage.postsScheduled, limit: entitlements.maxScheduledMonthly };
  }
  return { ok: false, reason: "x", used: usage.xPosts, limit: x.limit };
}

/** Gives back publications booked with reservePosts() (e.g. a scheduled post deleted before it went out). */
export async function releasePosts(ownerId: number, amount: { posts: number; xPosts: number }, month = usageMonth()): Promise<void> {
  await incrementUsage(ownerId, { postsScheduled: -Math.abs(amount.posts), xPosts: -Math.abs(amount.xPosts) }, month);
}

/** Post targets that hold a quota booking until they are published (released when they are cancelled). */
export const REFUNDABLE_TARGET_STATUSES = ["pending", "scheduled", "failed", "needs_reauth"] as const;

/**
 * Gives back the quota of unpublished targets that are being cancelled or deleted (channel
 * disconnected, workspace deleted), in the month each one was booked in.
 */
export async function releaseTargetsQuota(ownerId: number, targets: ReadonlyArray<{ platform: string; quota_month: string | null }>): Promise<void> {
  const byMonth = new Map<string, { posts: number; xPosts: number }>();
  for (const t of targets) {
    if (!t.quota_month) continue;
    const m = byMonth.get(t.quota_month) ?? { posts: 0, xPosts: 0 };
    m.posts += 1;
    if (t.platform === "x") m.xPosts += 1;
    byMonth.set(t.quota_month, m);
  }
  for (const [month, amount] of byMonth) await releasePosts(ownerId, amount, month);
}

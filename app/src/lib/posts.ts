import "server-only";
import { getDb, nextId, now } from "./db";
import type { PostRow, PostTargetRow } from "./db/schema";
import { getWorkspaceChannels, type ChannelRecord } from "./channels";
import { getEntitlementsForUserId } from "./plans";
import { checkQuotaAlerts } from "./notify/quota";
import { getUsage, releasePosts, reservePosts, usageMonth } from "./usage";
import type { WorkspaceRecord } from "./workspaces";
import {
  aggregatePostStatus,
  canPublishDirectly,
  canTransition,
  isEditable,
  isPostStatus,
  mergeContent,
  normalizeLabels,
  normalizeOverride,
  normalizePostContent,
  normalizePostSource,
  parseJson,
  parseJsonList,
  roleCan,
  validatePostForChannel,
} from "@/social/normalize";
import type { ContentOverride, MediaInfo, Platform, PostContent, PostSource, PostStatus, TargetStatus, ValidationResult, WorkspaceRole } from "@/social/types";

/**
 * Posts and their publications (post_targets), with the status rules and the monthly quota.
 *
 * Fully migrated to MongoDB native driver.
 */

export interface TargetRecord {
  id: number;
  postId: number;
  channelId: number;
  platform: Platform;
  override: ContentOverride;
  status: TargetStatus;
  scheduledAt: string | null;
  nextAttemptAt: string | null;
  attempts: number;
  externalId: string | null;
  permalink: string | null;
  publishedAt: string | null;
  error: string | null;
  errorKind: string | null;
  quotaMonth: string | null;
}

export interface PostRecord {
  id: number;
  workspaceId: number;
  authorId: number | null;
  status: PostStatus;
  scheduledAt: string | null;
  content: PostContent;
  labels: string[];
  source: PostSource;
  sourceRef: string | null;
  isEvergreen: boolean;
  recycleCount: number;
  approvedBy: number | null;
  approvedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  targets: TargetRecord[];
}

export function toTargetRecord(row: PostTargetRow): TargetRecord {
  return {
    id: row.id,
    postId: row.post_id,
    channelId: row.channel_id,
    platform: row.platform as Platform,
    override: normalizeOverride(parseJson(row.override)),
    status: row.status,
    scheduledAt: row.scheduled_at,
    nextAttemptAt: row.next_attempt_at,
    attempts: row.attempts,
    externalId: row.external_id,
    permalink: row.permalink,
    publishedAt: row.published_at,
    error: row.error,
    errorKind: row.error_kind,
    quotaMonth: row.quota_month,
  };
}

export function toPostRecord(row: PostRow, targets: PostTargetRow[] = []): PostRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    authorId: row.author_id,
    status: isPostStatus(row.status) ? row.status : "draft",
    scheduledAt: row.scheduled_at,
    content: normalizePostContent(parseJson(row.content)),
    labels: parseJsonList(row.labels),
    source: normalizePostSource(row.source),
    sourceRef: row.source_ref,
    isEvergreen: row.is_evergreen === 1,
    recycleCount: row.recycle_count,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    targets: targets.map(toTargetRecord),
  };
}

export async function getPost(workspaceId: number, postId: number): Promise<PostRecord | undefined> {
  if (!Number.isInteger(postId) || postId < 1) return undefined;
  const db = await getDb();
  const row = await db.posts.findOne({ id: postId, workspace_id: workspaceId });
  if (!row) return undefined;
  const targets = await db.post_targets.find({ post_id: postId }).sort({ id: 1 }).toArray();
  return toPostRecord(row as PostRow, targets as PostTargetRow[]);
}

export interface PostListFilter {
  status?: PostStatus[];
  from?: string;
  to?: string;
  channelId?: number;
  label?: string;
  limit?: number;
  offset?: number;
  order?: "scheduled_asc" | "scheduled_desc" | "updated_desc";
}

export async function listPosts(workspaceId: number, filter: PostListFilter = {}): Promise<PostRecord[]> {
  const db = await getDb();
  const q: Record<string, unknown> = { workspace_id: workspaceId };
  if (filter.status?.length) q.status = { $in: filter.status };
  if (filter.from || filter.to) {
    const range: Record<string, string> = {};
    if (filter.from) range.$gte = filter.from;
    if (filter.to) range.$lt = filter.to;
    q.scheduled_at = range;
  }
  if (filter.channelId) {
    const postIds = await db.post_targets.find({ channel_id: filter.channelId }).project({ post_id: 1 }).toArray();
    q.id = { $in: postIds.map((t) => t.post_id) };
  }
  if (filter.label) {
    const escaped = JSON.stringify(filter.label).slice(1, -1).replace(/[%_]/g, "");
    q.labels = { $regex: escaped };
  }

  let sort: Record<string, 1 | -1> =
    filter.order === "scheduled_desc"
      ? { scheduled_at: -1, id: -1 }
      : filter.order === "updated_desc"
        ? { updated_at: -1, id: -1 }
        : { scheduled_at: 1, id: 1 };

  const limit = Math.min(filter.limit ?? 100, 1000);
  const offset = filter.offset ?? 0;
  const rows = await db.posts.find(q).sort(sort).skip(offset).limit(limit).toArray();
  if (!rows.length) return [];

  const targets = await db.post_targets.find({ post_id: { $in: rows.map((r) => r.id) } }).sort({ id: 1 }).toArray();
  const byPost = new Map<number, PostTargetRow[]>();
  for (const t of targets) {
    const list = byPost.get(t.post_id) ?? [];
    list.push(t as PostTargetRow);
    byPost.set(t.post_id, list);
  }
  return rows.map((r) => toPostRecord(r as PostRow, byPost.get(r.id) ?? []));
}

export async function countPostsByStatus(workspaceId: number): Promise<Record<PostStatus, number>> {
  const db = await getDb();
  const rows = await db.posts.aggregate([
    { $match: { workspace_id: workspaceId } },
    { $group: { _id: "$status", n: { $sum: 1 } } },
  ]).toArray();
  const out = { draft: 0, pending_approval: 0, approved: 0, scheduled: 0, publishing: 0, published: 0, partially_failed: 0, failed: 0 } as Record<PostStatus, number>;
  for (const r of rows) if (isPostStatus(r._id)) out[r._id as PostStatus] = r.n;
  return out;
}

export async function getMediaInfo(workspaceId: number, ids: number[]): Promise<MediaInfo[]> {
  const clean = [...new Set(ids.filter((n) => Number.isInteger(n) && n > 0))];
  if (!clean.length) return [];
  const db = await getDb();
  const rows = await db.media.find({ workspace_id: workspaceId, id: { $in: clean } }).toArray();
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    mime: r.mime,
    size: Number(r.size),
    width: r.width,
    height: r.height,
    duration: r.duration === null || r.duration === undefined ? null : Number(r.duration),
    altText: (r as any).alt_text ?? r.alt ?? null,
    url: r.url,
  }));
}

export async function validatePost(
  workspaceId: number,
  content: PostContent,
  targets: Array<{ channel: Pick<ChannelRecord, "id" | "platform">; override?: ContentOverride | null }>,
): Promise<Map<number, ValidationResult>> {
  const effective = targets.map((t) => ({ channelId: t.channel.id, platform: t.channel.platform, content: mergeContent(content, t.override) }));
  const media = await getMediaInfo(workspaceId, effective.flatMap((e) => e.content.mediaIds));
  return new Map(effective.map((e) => [e.channelId, validatePostForChannel(e.content, media, e.platform)]));
}

export type SaveIntent = "draft" | "submit" | "schedule" | "publish_now";

export interface SavePostInput {
  workspace: Pick<WorkspaceRecord, "id" | "ownerId" | "settings">;
  actor: { userId: number | null; role: WorkspaceRole };
  postId?: number;
  content: unknown;
  overrides?: Record<number, unknown>;
  channelIds: number[];
  labels?: unknown;
  scheduledAt?: string | null;
  intent: SaveIntent;
  source?: PostSource;
  sourceRef?: string | null;
  isEvergreen?: boolean;
}

export type SavePostError =
  | { code: "not_found" }
  | { code: "forbidden" }
  | { code: "not_editable"; status: PostStatus }
  | { code: "no_channels" }
  | { code: "date_required" }
  | { code: "date_past" }
  | { code: "approval_required" }
  | { code: "invalid"; issues: Map<number, ValidationResult> }
  | { code: "quota"; reason: "posts" | "x"; used: number; limit: number };

export type SavePostResult = { ok: true; post: PostRecord } | ({ ok: false } & SavePostError);

const PAST_GRACE_MS = 2 * 60_000;
const MAX_AHEAD_MS = 2 * 366 * 86_400_000;

function statusesFor(intent: SaveIntent): { post: PostStatus; target: TargetStatus } {
  if (intent === "submit") return { post: "pending_approval", target: "pending" };
  if (intent === "schedule" || intent === "publish_now") return { post: "scheduled", target: "scheduled" };
  return { post: "draft", target: "pending" };
}

class ConcurrentChange extends Error {}

async function upsertTarget(
  db: Awaited<ReturnType<typeof getDb>>,
  t: {
    postId: number;
    workspaceId: number;
    channel: Pick<ChannelRecord, "id" | "platform">;
    override: ContentOverride;
    status: TargetStatus;
    scheduledAt: string | null;
    quotaMonth: string | null;
    ts: string;
  },
): Promise<void> {
  const values = {
    override: JSON.stringify(t.override),
    status: t.status,
    scheduled_at: t.scheduledAt,
    next_attempt_at: t.status === "scheduled" ? t.scheduledAt : null,
    quota_month: t.quotaMonth,
    updated_at: t.ts,
  };
  const found = await db.post_targets.findOne(
    { post_id: t.postId, channel_id: t.channel.id },
    { projection: { id: 1, status: 1 } },
  );
  if (found) {
    const extra =
      found.status === "failed" || found.status === "needs_reauth"
        ? { attempts: 0, error: null, error_kind: null }
        : {};
    await db.post_targets.updateOne(
      {
        id: found.id,
        status: { $nin: ["claimed", "uploading", "container_created", "publishing", "published"] },
      },
      { $set: { ...values, ...extra } },
    );
    return;
  }
  const id = await nextId(db, "post_targets");
  await db.post_targets.insertOne({
    id,
    ...values,
    post_id: t.postId,
    workspace_id: t.workspaceId,
    channel_id: t.channel.id,
    platform: t.channel.platform,
    attempts: 0,
    lease_until: null,
    lease_token: null,
    external_id: null,
    container_id: null,
    upload_state: "{}",
    permalink: null,
    published_at: null,
    error: null,
    error_kind: null,
    created_at: t.ts,
  } as any);
}

export async function savePost(input: SavePostInput): Promise<SavePostResult> {
  const { workspace, actor, intent } = input;
  if (!roleCan(actor.role, "post.create")) return { ok: false, code: "forbidden" };
  if ((intent === "schedule" || intent === "publish_now") && !canPublishDirectly(actor.role, workspace.settings))
    return { ok: false, code: "approval_required" };

  const db = await getDb();
  const existing = input.postId ? await getPost(workspace.id, input.postId) : undefined;
  if (input.postId && !existing) return { ok: false, code: "not_found" };
  const next = statusesFor(intent);
  if (existing && (!isEditable(existing.status) || !canTransition(existing.status, next.post)))
    return { ok: false, code: "not_editable", status: existing.status };

  const content = normalizePostContent(input.content);
  const channels = await getWorkspaceChannels(workspace.id);
  const wanted = [...new Set(input.channelIds)];
  const selected = channels.filter((c) => wanted.includes(c.id));
  if (!selected.length && intent !== "draft") return { ok: false, code: "no_channels" };

  let scheduledAt: string | null = input.scheduledAt ?? existing?.scheduledAt ?? null;
  if (intent === "publish_now") scheduledAt = now();
  if (scheduledAt) {
    const ms = Date.parse(scheduledAt);
    if (!Number.isFinite(ms)) return { ok: false, code: "date_required" };
    if (intent === "schedule" && ms < Date.now() - PAST_GRACE_MS) return { ok: false, code: "date_past" };
    if (ms > Date.now() + MAX_AHEAD_MS) return { ok: false, code: "date_required" };
    scheduledAt = new Date(ms).toISOString();
  }
  if (intent === "schedule" && !scheduledAt) return { ok: false, code: "date_required" };

  const overrides = new Map<number, ContentOverride>(
    selected.map((c) => [
      c.id,
      normalizeOverride(input.overrides?.[c.id] ?? existing?.targets.find((t) => t.channelId === c.id)?.override ?? {}),
    ]),
  );

  if (intent !== "draft") {
    const issues = await validatePost(
      workspace.id,
      content,
      selected.map((c) => ({ channel: c, override: overrides.get(c.id) })),
    );
    if ([...issues.values()].some((r) => r.errors.length)) return { ok: false, code: "invalid", issues };
  }

  const month = usageMonth();
  const previous = new Map((existing?.targets ?? []).map((t) => [t.channelId, t]));
  const book = { posts: 0, xPosts: 0 };
  const refund = { posts: 0, xPosts: 0 };
  const quotaMonth = new Map<number, string | null>();
  for (const c of selected) {
    const prev = previous.get(c.id);
    const counted = prev?.quotaMonth ?? null;
    if (next.target === "scheduled") {
      if (!counted) {
        book.posts += 1;
        if (c.platform === "x") book.xPosts += 1;
        quotaMonth.set(c.id, month);
      } else quotaMonth.set(c.id, counted);
    } else {
      if (counted === month) {
        refund.posts += 1;
        if (c.platform === "x") refund.xPosts += 1;
      }
      quotaMonth.set(c.id, null);
    }
  }
  const removed = (existing?.targets ?? []).filter((t) => !selected.some((c) => c.id === t.channelId));
  for (const t of removed) {
    if (t.quotaMonth === month) {
      refund.posts += 1;
      if (t.platform === "x") refund.xPosts += 1;
    }
  }
  const entitlements = book.posts ? await getEntitlementsForUserId(workspace.ownerId) : null;
  if (book.posts && entitlements) {
    const reserved = await reservePosts(workspace.ownerId, book, entitlements, month);
    if (!reserved.ok) return { ok: false, code: "quota", reason: reserved.reason, used: reserved.used, limit: reserved.limit };
  }

  const ts = now();
  let postId: number;
  try {
    if (existing) {
      const approval =
        next.post === "draft" || next.post === "pending_approval"
          ? { approved_by: null, approved_at: null }
          : {};
      const res = await db.posts.updateOne(
        { id: existing.id, status: existing.status },
        {
          $set: {
            status: next.post,
            scheduled_at: scheduledAt,
            content: JSON.stringify(content),
            labels: JSON.stringify(normalizeLabels(input.labels ?? existing.labels ?? [])),
            is_evergreen: (input.isEvergreen ?? existing.isEvergreen ?? false) ? 1 : 0,
            updated_at: ts,
            ...approval,
          },
        },
      );
      if (res.modifiedCount !== 1) throw new ConcurrentChange();
      postId = existing.id;
    } else {
      postId = await nextId(db, "posts");
      await db.posts.insertOne({
        id: postId,
        workspace_id: workspace.id,
        author_id: actor.userId,
        status: next.post,
        scheduled_at: scheduledAt,
        content: JSON.stringify(content),
        labels: JSON.stringify(normalizeLabels(input.labels ?? [])),
        source: input.source ?? "manual",
        source_ref: input.sourceRef ?? null,
        is_evergreen: (input.isEvergreen ?? false) ? 1 : 0,
        recycle_count: 0,
        last_recycled_at: null,
        approved_by: null,
        approved_at: null,
        published_at: null,
        created_at: ts,
        updated_at: ts,
      } as any);
    }

    if (removed.length) {
      await db.post_targets.deleteMany({ id: { $in: removed.map((t) => t.id) } });
    }
    for (const c of selected) {
      await upsertTarget(db, {
        postId,
        workspaceId: workspace.id,
        channel: c,
        override: overrides.get(c.id) ?? {},
        status: next.target,
        scheduledAt: next.target === "scheduled" ? scheduledAt : null,
        quotaMonth: quotaMonth.get(c.id) ?? null,
        ts,
      });
    }
  } catch (error) {
    if (book.posts) await releasePosts(workspace.ownerId, book, month);
    if (error instanceof ConcurrentChange)
      return { ok: false, code: "not_editable", status: (await getPost(workspace.id, existing!.id))?.status ?? existing!.status };
    throw error;
  }

  if (refund.posts) await releasePosts(workspace.ownerId, refund, month);
  if (entitlements) {
    const usage = await getUsage(workspace.ownerId, month);
    await checkQuotaAlerts(workspace.ownerId, "posts", usage.postsScheduled, entitlements.maxScheduledMonthly);
    if (book.xPosts && entitlements.maxXPostsMonthly > 0)
      await checkQuotaAlerts(workspace.ownerId, "x", usage.xPosts, entitlements.maxXPostsMonthly);
  }
  return { ok: true, post: (await getPost(workspace.id, postId))! };
}

export async function transitionPost(
  postId: number,
  from: PostStatus,
  to: PostStatus,
  extra: Partial<Pick<PostRow, "approved_by" | "approved_at" | "published_at" | "scheduled_at">> = {},
): Promise<boolean> {
  if (!canTransition(from, to)) return false;
  const db = await getDb();
  const res = await db.posts.updateOne(
    { id: postId, status: from },
    { $set: { status: to, ...extra, updated_at: now() } },
  );
  return res.modifiedCount === 1;
}

export type ApprovalResult = { ok: true; status: PostStatus } | { ok: false; error: "not_found" | "forbidden" | "state" | "quota" };

export async function approvePost(
  workspace: Pick<WorkspaceRecord, "id" | "ownerId" | "settings">,
  postId: number,
  approver: { userId: number | null; role: WorkspaceRole | "guest" },
): Promise<ApprovalResult> {
  if (approver.role !== "guest" && !roleCan(approver.role, "approve")) return { ok: false, error: "forbidden" };
  const post = await getPost(workspace.id, postId);
  if (!post) return { ok: false, error: "not_found" };
  if (post.status !== "pending_approval") return { ok: false, error: "state" };
  const ts = now();
  const future = post.scheduledAt && Date.parse(post.scheduledAt) > Date.now() - PAST_GRACE_MS;
  if (!future) {
    return (await transitionPost(post.id, "pending_approval", "approved", { approved_by: approver.userId, approved_at: ts }))
      ? { ok: true, status: "approved" }
      : { ok: false, error: "state" };
  }
  const result = await savePost({
    workspace,
    actor: { userId: approver.userId, role: "owner" },
    postId: post.id,
    content: post.content,
    overrides: Object.fromEntries(post.targets.map((t) => [t.channelId, t.override])),
    channelIds: post.targets.map((t) => t.channelId),
    labels: post.labels,
    scheduledAt: post.scheduledAt,
    intent: "schedule",
  });
  if (!result.ok) return { ok: false, error: result.code === "quota" ? "quota" : "state" };
  const db = await getDb();
  await db.posts.updateOne({ id: post.id }, { $set: { approved_by: approver.userId, approved_at: ts } });
  return { ok: true, status: "scheduled" };
}

export async function rejectPost(workspaceId: number, postId: number): Promise<boolean> {
  const post = await getPost(workspaceId, postId);
  if (!post || post.status !== "pending_approval") return false;
  return transitionPost(post.id, "pending_approval", "draft");
}

export async function refreshPostStatus(postId: number): Promise<PostStatus | null> {
  const db = await getDb();
  const post = await db.posts.findOne({ id: postId }, { projection: { status: 1 } });
  if (!post || !isPostStatus(post.status)) return null;
  const targets = await db.post_targets.find({ post_id: postId }).project({ status: 1, published_at: 1 }).toArray();
  const status = aggregatePostStatus(targets.map((t) => t.status));
  if (status === post.status) return status;
  const done = status === "published" || status === "partially_failed" || status === "failed";
  const last = targets.map((t) => t.published_at).filter(Boolean).sort().pop() ?? null;
  await db.posts.updateOne(
    { id: postId },
    { $set: { status, published_at: done ? (last ?? now()) : null, updated_at: now() } },
  );
  return status;
}

export async function deletePost(workspace: Pick<WorkspaceRecord, "id" | "ownerId">, postId: number): Promise<boolean> {
  const post = await getPost(workspace.id, postId);
  if (!post) return false;
  if (post.status === "publishing") return false;

  const month = usageMonth();
  const refund = { posts: 0, xPosts: 0 };
  for (const t of post.targets) {
    if (t.status !== "published" && t.quotaMonth === month) {
      refund.posts += 1;
      if (t.platform === "x") refund.xPosts += 1;
    }
  }

  const db = await getDb();
  const targetIds = post.targets.map((t) => t.id);
  if (targetIds.length) {
    await db.post_metrics.deleteMany({ post_target_id: { $in: targetIds } });
  }
  await db.post_targets.deleteMany({ post_id: post.id });
  await db.post_comments.deleteMany({ post_id: post.id });
  await db.short_links.updateMany({ post_id: post.id }, { $set: { post_id: null } });
  await db.posts.deleteOne({ id: post.id });

  if (refund.posts) await releasePosts(workspace.ownerId, refund, month);
  return true;
}

export interface CommentRecord {
  id: number;
  userId: number | null;
  authorName: string;
  kind: "note" | "approved" | "rejected" | "system";
  body: string;
  createdAt: string;
}

export async function addPostComment(
  post: { id: number; workspaceId: number },
  author: { userId: number | null; name: string },
  kind: CommentRecord["kind"],
  body: string,
): Promise<void> {
  const db = await getDb();
  const id = await nextId(db, "post_comments");
  await db.post_comments.insertOne({
    id,
    post_id: post.id,
    workspace_id: post.workspaceId,
    user_id: author.userId,
    author_name: author.name.trim().slice(0, 120) || "Guest",
    kind,
    body: body.trim().slice(0, 5000),
    created_at: now(),
  } as any);
}

export async function getPostComments(workspaceId: number, postId: number): Promise<CommentRecord[]> {
  const db = await getDb();
  const rows = await db.post_comments
    .find({ post_id: postId, workspace_id: workspaceId })
    .sort({ created_at: 1, id: 1 })
    .toArray();
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    authorName: r.author_name,
    kind: r.kind as CommentRecord["kind"],
    body: r.body,
    createdAt: r.created_at,
  }));
}

export async function takenTimes(channelId: number, fromIso: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.post_targets
    .find({
      channel_id: channelId,
      status: { $nin: ["cancelled", "failed"] },
      scheduled_at: { $gte: fromIso },
    })
    .project({ scheduled_at: 1 })
    .toArray();
  return rows.map((r) => r.scheduled_at).filter((v): v is string => Boolean(v));
}

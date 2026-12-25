import "server-only";
import crypto from "node:crypto";
import { getDb, nextId, now } from "./db";
import type { WorkspaceRow } from "./db/types";
import { atLimit, getEntitlementsForUserId, type Entitlements } from "./entitlements";
import { getDriverChannel } from "./channels";
import { canRevoke } from "./platforms/extras";
import { randomToken } from "./tokens";
import { REFUNDABLE_TARGET_STATUSES, releaseTargetsQuota } from "./usage";
import { DEFAULT_WORKSPACE_SETTINGS, normalizeEmail, normalizeTimeZone, normalizeWorkspaceSettings, parseJson, roleAtLeast } from "@/social/normalize";
import type { AssignableRole, WorkspaceRole, WorkspaceSettings } from "@/social/types";

/**
 * Workspaces: each account gets a personal workspace on its first dashboard visit or when created by an administrator and can create more (one per brand or client) and be invited into other people's.
 *
 * Routing: dashboard pages live under /dashboard/w/<workspace id>/…; /dashboard redirects to the
 * workspace remembered in the WORKSPACE_COOKIE, else the personal one. Every page and action
 * checks membership and role with requireWorkspace() / guardWorkspace() (src/lib/dashboard.ts).
 *
 * Limits come from the OWNER's plan and count across all workspaces the owner owns.
 *
 * Fully migrated to MongoDB native driver.
 */

/** Cookie with the id of the workspace used last (only a hint: membership is always checked). */
export const WORKSPACE_COOKIE = "qz_ws";
export const MAX_WORKSPACES_PER_USER = 50;
export const INVITE_TTL_DAYS = 14;

export interface WorkspaceRecord {
  id: number;
  ownerId: number;
  name: string;
  timezone: string;
  settings: WorkspaceSettings;
  isPersonal: boolean;
  createdAt: string;
}

export interface Membership {
  workspace: WorkspaceRecord;
  role: WorkspaceRole;
}

export function toWorkspaceRecord(row: WorkspaceRow): WorkspaceRecord {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    timezone: normalizeTimeZone(row.timezone),
    settings: normalizeWorkspaceSettings(parseJson(row.settings)),
    isPersonal: row.is_personal === 1,
    createdAt: row.created_at,
  };
}

const validId = (id: number) => Number.isInteger(id) && id > 0;

/** Workspaces the user belongs to, with their role: personal first, then by name. */
export async function getUserWorkspaces(userId: number): Promise<Membership[]> {
  const db = await getDb();
  const memberships = await db.workspace_members.find({ user_id: userId }).toArray();
  if (!memberships.length) return [];
  const wsIds = memberships.map((m) => m.workspace_id);
  const workspaces = await db.workspaces.find({ id: { $in: wsIds } }).toArray();
  const wsMap = new Map(workspaces.map((w) => [w.id, w]));
  const roleMap = new Map(memberships.map((m) => [m.workspace_id, m.role]));

  return memberships
    .map((m) => {
      const row = wsMap.get(m.workspace_id);
      if (!row) return null;
      return { workspace: toWorkspaceRecord(row as WorkspaceRow), role: (roleMap.get(m.workspace_id) as WorkspaceRole) ?? "viewer" };
    })
    .filter((x): x is Membership => x !== null)
    .sort(
      (a, b) =>
        Number(b.workspace.isPersonal && b.workspace.ownerId === userId) -
          Number(a.workspace.isPersonal && a.workspace.ownerId === userId) ||
        a.workspace.name.localeCompare(b.workspace.name),
    );
}

export async function getWorkspace(workspaceId: number): Promise<WorkspaceRecord | undefined> {
  if (!validId(workspaceId)) return undefined;
  const db = await getDb();
  const row = await db.workspaces.findOne({ id: workspaceId });
  return row ? toWorkspaceRecord(row as WorkspaceRow) : undefined;
}

/** The user's membership of a workspace (undefined when not a member). */
export async function getMembership(workspaceId: number, userId: number): Promise<Membership | undefined> {
  if (!validId(workspaceId)) return undefined;
  const db = await getDb();
  const member = await db.workspace_members.findOne({ workspace_id: workspaceId, user_id: userId });
  if (!member) return undefined;
  const ws = await db.workspaces.findOne({ id: workspaceId });
  if (!ws) return undefined;
  return { workspace: toWorkspaceRecord(ws as WorkspaceRow), role: member.role as WorkspaceRole };
}

/** True when the user is a member with at least `minRole`. */
export async function hasWorkspaceRole(workspaceId: number, userId: number, minRole: WorkspaceRole): Promise<boolean> {
  const m = await getMembership(workspaceId, userId);
  return Boolean(m && roleAtLeast(m.role, minRole));
}

/** Plan limits of a workspace = its owner's entitlements. */
export async function getWorkspaceEntitlements(workspace: Pick<WorkspaceRecord, "ownerId">): Promise<Entitlements> {
  return getEntitlementsForUserId(workspace.ownerId);
}

export async function createWorkspace(
  ownerId: number,
  input: { name: string; timezone?: string; personal?: boolean; settings?: Partial<WorkspaceSettings> },
): Promise<WorkspaceRecord> {
  const db = await getDb();
  const ts = now();
  const settings = normalizeWorkspaceSettings({ ...DEFAULT_WORKSPACE_SETTINGS, ...input.settings });
  const workspaceId = await nextId(db, "workspaces");
  const memberId = await nextId(db, "workspace_members");

  await db.workspaces.insertOne({
    id: workspaceId,
    owner_id: ownerId,
    name: input.name.trim().slice(0, 120) || "Workspace",
    timezone: normalizeTimeZone(input.timezone),
    settings: JSON.stringify(settings),
    is_personal: input.personal ? 1 : 0,
    recycle_settings: null,
    created_at: ts,
    updated_at: ts,
  } as any);

  await db.workspace_members.insertOne({
    id: memberId,
    workspace_id: workspaceId,
    user_id: ownerId,
    role: "owner",
    created_at: ts,
  } as any);

  return (await getWorkspace(workspaceId))!;
}

/**
 * The user's personal workspace, created when missing (sign-up, first dashboard visit, users
 * created by the admin or from ADMIN_EMAIL). Safe to call on every request: concurrent first
 * visits that both create one keep the oldest.
 */
export async function ensurePersonalWorkspace(user: { id: number; name: string }, timezone?: string): Promise<WorkspaceRecord> {
  const db = await getDb();
  const find = () => db.workspaces.find({ owner_id: user.id, is_personal: 1 }).sort({ id: 1 }).toArray();
  const existing = await find();
  if (existing.length) return toWorkspaceRecord(existing[0] as WorkspaceRow);
  const first = (user.name.trim().split(/\s+/)[0] || "My").slice(0, 60);
  await createWorkspace(user.id, { name: `${first}'s workspace`, timezone, personal: true });
  const rows = await find();
  for (const extra of rows.slice(1)) await deleteWorkspaceData(extra.id);
  return toWorkspaceRecord(rows[0] as WorkspaceRow);
}

export async function updateWorkspace(workspaceId: number, input: { name?: string; timezone?: string; settings?: WorkspaceSettings }): Promise<void> {
  const db = await getDb();
  const $set: Record<string, unknown> = { updated_at: now() };
  if (input.name !== undefined) $set.name = input.name.trim().slice(0, 120) || "Workspace";
  if (input.timezone !== undefined) $set.timezone = normalizeTimeZone(input.timezone);
  if (input.settings !== undefined) $set.settings = JSON.stringify(normalizeWorkspaceSettings(input.settings));
  await db.workspaces.updateOne({ id: workspaceId }, { $set });
}

/**
 * Workspaces whose owner is banned: the background jobs (publishing, RSS, recycling, analytics)
 * skip them until the admin lifts the ban.
 */
export async function bannedOwnerWorkspaceIds(): Promise<number[]> {
  const db = await getDb();
  const bannedUsers = await db.users.find({ status: "banned" }).project({ id: 1 }).toArray();
  if (!bannedUsers.length) return [];
  const ownerIds = bannedUsers.map((u) => u.id);
  const rows = await db.workspaces.find({ owner_id: { $in: ownerIds } }).project({ id: 1 }).toArray();
  return rows.map((r) => r.id);
}

/**
 * Revokes the tokens of the workspace's connected channels at the networks whose driver can
 * (best effort, like Disconnect). Returns how many were revoked.
 */
async function revokeWorkspaceChannels(workspaceId: number): Promise<number> {
  const db = await getDb();
  const rows = await db.channels
    .find({ workspace_id: workspaceId, status: { $ne: "disconnected" } })
    .project({ id: 1, platform: 1 })
    .toArray();
  if (!rows.length) return 0;
  const { driverContext, driverFor } = await import("./engine/context");
  const results = await Promise.all(
    rows.map(async (row) => {
      try {
        const channel = await getDriverChannel(row.id);
        const driver = channel ? await driverFor(channel.platform) : null;
        if (!channel || !driver || !canRevoke(driver)) return false;
        return await driver.revoke(await driverContext(channel.platform), channel);
      } catch {
        return false;
      }
    }),
  );
  return results.filter(Boolean).length;
}

/**
 * Deletes a workspace and everything in it. Tokens are revoked at the networks first (best
 * effort) and the monthly quota of publications that weren't published yet is given back to the
 * owner, as when a channel is disconnected. Callers delete the media FILES first
 * (deleteWorkspaceMediaFiles in src/lib/media/service.ts); RSS items go with their feeds.
 */
export async function deleteWorkspaceData(workspaceId: number): Promise<void> {
  const db = await getDb();
  await revokeWorkspaceChannels(workspaceId);
  const ws = await db.workspaces.findOne({ id: workspaceId }, { projection: { owner_id: 1 } });
  const unpublished = await db.post_targets
    .find({
      workspace_id: workspaceId,
      status: { $in: [...REFUNDABLE_TARGET_STATUSES] },
      quota_month: { $ne: null },
    })
    .project({ platform: 1, quota_month: 1 })
    .toArray();

  // RSS
  const feeds = await db.rss_feeds.find({ workspace_id: workspaceId }).project({ id: 1 }).toArray();
  if (feeds.length) {
    await db.rss_items.deleteMany({ feed_id: { $in: feeds.map((f) => f.id) } });
  }
  await db.rss_feeds.deleteMany({ workspace_id: workspaceId });

  // Short links clicks
  const links = await db.short_links.find({ workspace_id: workspaceId }).project({ id: 1 }).toArray();
  if (links.length) {
    await db.link_clicks_daily.deleteMany({ link_id: { $in: links.map((l) => l.id) } });
  }

  // Child collections
  await db.post_metrics.deleteMany({ workspace_id: workspaceId });
  await db.post_comments.deleteMany({ workspace_id: workspaceId });
  await db.post_attempts.deleteMany({ workspace_id: workspaceId });
  await db.post_targets.deleteMany({ workspace_id: workspaceId });
  await db.posts.deleteMany({ workspace_id: workspaceId });
  await db.short_links.deleteMany({ workspace_id: workspaceId });
  await db.approval_links.deleteMany({ workspace_id: workspaceId });
  await db.media.deleteMany({ workspace_id: workspaceId });
  await db.media_folders.deleteMany({ workspace_id: workspaceId });
  await db.channels.deleteMany({ workspace_id: workspaceId });
  await db.notify_channels.deleteMany({ workspace_id: workspaceId });
  await db.api_keys.deleteMany({ workspace_id: workspaceId });
  await db.workspace_invites.deleteMany({ workspace_id: workspaceId });
  await db.workspace_members.deleteMany({ workspace_id: workspaceId });
  await db.connect_sessions.deleteMany({ workspace_id: workspaceId });

  await db.alert_log.updateMany({ workspace_id: workspaceId }, { $set: { workspace_id: null } });
  await db.workspaces.deleteOne({ id: workspaceId });

  if (ws && unpublished.length) await releaseTargetsQuota(ws.owner_id, unpublished as any);
}

// ── Members and seats ──

export interface MemberRecord {
  userId: number;
  name: string;
  email: string;
  role: WorkspaceRole;
  joinedAt: string;
}

export async function getMembers(workspaceId: number): Promise<MemberRecord[]> {
  const db = await getDb();
  const members = await db.workspace_members.find({ workspace_id: workspaceId }).sort({ id: 1 }).toArray();
  if (!members.length) return [];
  const userIds = members.map((m) => m.user_id);
  const users = await db.users.find({ id: { $in: userIds } }).project({ id: 1, name: 1, email: 1 }).toArray();
  const userMap = new Map(users.map((u) => [u.id, u]));
  return members.map((m) => {
    const u = userMap.get(m.user_id);
    return {
      userId: m.user_id,
      name: u?.name ?? "",
      email: u?.email ?? "",
      role: m.role as WorkspaceRole,
      joinedAt: m.created_at,
    };
  });
}

/**
 * Seats used by an owner: distinct people who are members of any workspace the owner owns (the
 * owner included) plus pending invites to addresses that aren't members yet.
 */
export async function countSeats(ownerId: number): Promise<number> {
  const db = await getDb();
  const owned = await db.workspaces.find({ owner_id: ownerId }).project({ id: 1 }).toArray();
  if (!owned.length) return 1;
  const ids = owned.map((w) => w.id);

  const members = await db.workspace_members.find({ workspace_id: { $in: ids } }).toArray();
  const userIds = [...new Set(members.map((m) => m.user_id))];
  const users = userIds.length
    ? await db.users.find({ id: { $in: userIds } }).project({ id: 1, email: 1 }).toArray()
    : [];
  const people = new Set(userIds);
  people.add(ownerId);
  const memberEmails = new Set(users.map((u) => u.email.toLowerCase()));

  const invites = await db.workspace_invites
    .find({ workspace_id: { $in: ids }, expires_at: { $gt: now() } })
    .project({ email: 1 })
    .toArray();
  const pending = new Set(invites.map((i) => i.email.toLowerCase()).filter((e) => !memberEmails.has(e)));
  return people.size + pending.size;
}

/** True when the owner may add one more person (an existing member of another owned workspace is free). */
export async function hasFreeSeat(ownerId: number, entitlements: Pick<Entitlements, "maxMembers">, email?: string): Promise<boolean> {
  if (entitlements.maxMembers <= 0) return true;
  if (email) {
    const db = await getDb();
    const user = await db.users.findOne({ email: email.toLowerCase() }, { projection: { id: 1 } });
    if (user) {
      const owned = await db.workspaces.find({ owner_id: ownerId }).project({ id: 1 }).toArray();
      if (owned.length) {
        const already = await db.workspace_members.findOne({
          workspace_id: { $in: owned.map((w) => w.id) },
          user_id: user.id,
        });
        if (already) return true;
      }
    }
  }
  return !atLimit(await countSeats(ownerId), entitlements.maxMembers);
}

export async function setMemberRole(workspaceId: number, userId: number, role: AssignableRole): Promise<void> {
  const db = await getDb();
  await db.workspace_members.updateOne(
    { workspace_id: workspaceId, user_id: userId, role: { $ne: "owner" } },
    { $set: { role } },
  );
}

export async function removeMember(workspaceId: number, userId: number): Promise<void> {
  const db = await getDb();
  await db.workspace_members.deleteOne({ workspace_id: workspaceId, user_id: userId, role: { $ne: "owner" } });
  // Their API keys for this workspace stop working with them.
  await db.api_keys.deleteMany({ workspace_id: workspaceId, user_id: userId });
}

// ── Invites ──

export interface InviteRecord {
  id: number;
  email: string;
  role: AssignableRole;
  invitedBy: number;
  expiresAt: string;
  createdAt: string;
}

export const hashInviteToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

export async function getInvites(workspaceId: number): Promise<InviteRecord[]> {
  const db = await getDb();
  const rows = await db.workspace_invites
    .find({ workspace_id: workspaceId, expires_at: { $gt: now() } })
    .sort({ id: -1 })
    .toArray();
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    role: r.role as AssignableRole,
    invitedBy: r.invited_by,
    expiresAt: r.expires_at,
    createdAt: r.created_at,
  }));
}

/**
 * Creates (or renews) an invite and returns its token: the invite link is /invite/<token>. The
 * caller checks the role and the free seat first (hasFreeSeat()).
 */
export async function createInvite(
  workspaceId: number,
  input: { email: string; role: AssignableRole; invitedBy: number },
): Promise<{ token: string } | { error: "email" | "member" }> {
  const email = normalizeEmail(input.email);
  if (!email) return { error: "email" };
  const db = await getDb();

  const user = await db.users.findOne({ email }, { projection: { id: 1 } });
  if (user) {
    const member = await db.workspace_members.findOne({ workspace_id: workspaceId, user_id: user.id });
    if (member) return { error: "member" };
  }

  const token = randomToken(32);
  const ts = now();
  const values = {
    role: input.role,
    token_hash: hashInviteToken(token),
    invited_by: input.invitedBy,
    expires_at: new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000).toISOString(),
    created_at: ts,
  };

  const existing = await db.workspace_invites.findOne({ workspace_id: workspaceId, email });
  if (existing) {
    await db.workspace_invites.updateOne({ id: existing.id }, { $set: values });
  } else {
    const id = await nextId(db, "workspace_invites");
    await db.workspace_invites.insertOne({ id, workspace_id: workspaceId, email, ...values } as any);
  }
  return { token };
}

export async function revokeInvite(workspaceId: number, inviteId: number): Promise<boolean> {
  const db = await getDb();
  const res = await db.workspace_invites.deleteOne({ workspace_id: workspaceId, id: inviteId });
  return res.deletedCount > 0;
}

/** The invite behind a link (undefined when unknown or expired). */
export async function findInvite(token: string): Promise<(InviteRecord & { workspaceId: number }) | undefined> {
  if (!/^[\w-]{20,100}$/.test(token)) return undefined;
  const db = await getDb();
  const r = await db.workspace_invites.findOne({
    token_hash: hashInviteToken(token),
    expires_at: { $gt: now() },
  });
  return r
    ? {
        id: r.id,
        workspaceId: r.workspace_id,
        email: r.email,
        role: r.role as AssignableRole,
        invitedBy: r.invited_by,
        expiresAt: r.expires_at,
        createdAt: r.created_at,
      }
    : undefined;
}

export type AcceptInviteResult = { ok: true; workspaceId: number } | { ok: false; error: "invalid" | "email" | "seats" };

/** Joins the signed-in user to the invite's workspace. The account email must match the invite. */
export async function acceptInvite(token: string, user: { id: number; email: string }): Promise<AcceptInviteResult> {
  const invite = await findInvite(token);
  if (!invite) return { ok: false, error: "invalid" };
  if (invite.email !== user.email.toLowerCase()) return { ok: false, error: "email" };
  const workspace = await getWorkspace(invite.workspaceId);
  if (!workspace) return { ok: false, error: "invalid" };
  if (!(await inviteSeatOk(workspace))) return { ok: false, error: "seats" };

  const db = await getDb();
  const member = await db.workspace_members.findOne({ workspace_id: workspace.id, user_id: user.id });
  if (!member) {
    const id = await nextId(db, "workspace_members");
    await db.workspace_members.insertOne({
      id,
      workspace_id: workspace.id,
      user_id: user.id,
      role: invite.role,
      created_at: now(),
    } as any);
  }
  await db.workspace_invites.deleteOne({ id: invite.id });
  return { ok: true, workspaceId: workspace.id };
}

/** Seat check for accepting: the pending invite already holds a seat, so only over-limit plans (after a downgrade) refuse. */
export async function inviteSeatOk(workspace: Pick<WorkspaceRecord, "ownerId">): Promise<boolean> {
  const entitlements = await getWorkspaceEntitlements(workspace);
  return entitlements.maxMembers <= 0 || (await countSeats(workspace.ownerId)) <= entitlements.maxMembers;
}

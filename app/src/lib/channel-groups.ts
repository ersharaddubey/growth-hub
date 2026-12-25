import "server-only";
import { getDb, nextId, now } from "./db";

/** Named sets of channels per workspace ("All FB Pages"), with an optional first-comment template. */

export interface ChannelGroup {
  id: number;
  name: string;
  channelIds: number[];
  firstComment: string;
}

export const MAX_GROUPS = 50;

export async function getChannelGroups(workspaceId: number): Promise<ChannelGroup[]> {
  const db = await getDb();
  const rows = await db.channel_groups.find({ workspace_id: workspaceId }).sort({ name: 1 }).toArray();
  return rows.map((r) => ({ id: r.id, name: r.name, channelIds: r.channel_ids, firstComment: r.first_comment }));
}

/** Creates a group, or updates the one with the same name. */
export async function saveChannelGroup(workspaceId: number, input: { name: string; channelIds: number[]; firstComment: string }): Promise<"ok" | "invalid" | "limit"> {
  const db = await getDb();
  const name = input.name.trim().slice(0, 60);
  // Only channels of this workspace can be members.
  const channels = await db.channels.find({ workspace_id: workspaceId, id: { $in: input.channelIds } }).toArray();
  if (!name || !channels.length) return "invalid";
  const existing = await db.channel_groups.findOne({ workspace_id: workspaceId, name });
  if (!existing && (await db.channel_groups.countDocuments({ workspace_id: workspaceId })) >= MAX_GROUPS) return "limit";
  const data = { channel_ids: channels.map((c) => c.id), first_comment: input.firstComment.trim().slice(0, 2000), updated_at: now() };
  if (existing) await db.channel_groups.updateOne({ id: existing.id }, { $set: data });
  else await db.channel_groups.insertOne({ id: await nextId(db, "channel_groups"), workspace_id: workspaceId, name, created_at: now(), ...data });
  return "ok";
}

export async function deleteChannelGroup(workspaceId: number, groupId: number): Promise<boolean> {
  const db = await getDb();
  const result = await db.channel_groups.deleteOne({ workspace_id: workspaceId, id: groupId });
  return result.deletedCount === 1;
}

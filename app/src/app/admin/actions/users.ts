"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { guardAdmin } from "@/lib/admin";
import { hashPassword } from "@/lib/auth/password";
import { destroyAllSessions } from "@/lib/auth/session";
import { getDb, now, nextId } from "@/lib/db";
import { deleteWorkspaceMediaFiles } from "@/lib/media/service";
import { deleteWorkspaceData, ensurePersonalWorkspace } from "@/lib/workspaces";
import type { FormState } from "@/app/actions/types";

const userSchema = z.object({
  name: z.string().trim().min(2, "Enter a name.").max(120),
  email: z.email("Enter a valid email.").transform((v) => v.trim().toLowerCase()),
  role: z.enum(["user", "admin"]),
  status: z.enum(["active", "banned"]),
  plan_id: z.coerce.number().int().min(0),
  plan_expires_at: z.string().trim(),
  password: z.string().max(200),
});

function readUser(formData: FormData) {
  return userSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
    status: formData.get("status"),
    plan_id: formData.get("plan_id") || 0,
    plan_expires_at: formData.get("plan_expires_at") ?? "",
    password: formData.get("password") ?? "",
  });
}

function expiryIso(date: string): string | null {
  if (!date) return null;
  const d = new Date(`${date}T23:59:59Z`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export async function saveUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const rawId = Number(formData.get("user_id"));
  const userId = Number.isInteger(rawId) && rawId > 0 ? rawId : null;
  const guard = await guardAdmin();
  if (!guard.ok) return { error: guard.error };
  const parsed = readUser(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const data = parsed.data;
  if (data.password && data.password.length < 8) return { error: "Passwords must be at least 8 characters." };
  if (!userId && !data.password) return { error: "Set a password for the new user." };
  if (userId === guard.user.id && (data.role !== "admin" || data.status !== "active")) {
    return { error: "You can't remove your own admin access or ban yourself." };
  }

  const db = await getDb();
  const duplicate = await db.users.findOne({ email: data.email, ...(userId !== null ? { id: { $ne: userId } } : {}) }, { projection: { _id: 0, id: 1 } });
  if (duplicate) return { error: "Another user already has this email." };

  const planId = data.plan_id > 0 ? data.plan_id : null;
  const expires = planId ? expiryIso(data.plan_expires_at) : null;
  if (planId && !expires) return { error: "Choose the date the plan ends." };

  const ts = now();
  const values = {
    name: data.name,
    email: data.email,
    role: data.role,
    status: data.status,
    plan_id: planId,
    plan_expires_at: expires,
    updated_at: ts,
  };

  if (userId) {
    await db.users.updateOne({ id: userId }, { $set: { ...values, ...(data.password ? { password_hash: await hashPassword(data.password) } : {}) } });
    if (data.password || data.status === "banned") await destroyAllSessions(userId);
    return { success: "User saved." };
  }

  const newId = await nextId(db, "users");
  await db.users.insertOne({
    ...values,
    id: newId,
    password_hash: await hashPassword(data.password),
    stripe_customer_id: null,
    stripe_subscription_id: null,
    created_at: ts,
  });
  await ensurePersonalWorkspace({ id: newId, name: values.name });
  redirect(`/admin/users/${newId}?created=1`);
}

export async function deleteUser(userId: number): Promise<FormState> {
  const guard = await guardAdmin();
  if (!guard.ok) return { error: guard.error };
  if (userId === guard.user.id) return { error: "You can't delete your own account." };
  const db = await getDb();
  // Everything the account owns: its workspaces with their channels, posts, media records, team,
  // notification channels and API keys; memberships in other people's workspaces; usage counters.
  // Payments are kept (accounting); they show "Deleted user" in Admin → Payments.
  // Media files are deleted from the storage (local disk, S3 or Blob) before the rows.
  const owned = await db.workspaces.find({ owner_id: userId }, { projection: { _id: 0, id: 1 } }).toArray();
  for (const ws of owned) {
    await deleteWorkspaceMediaFiles(ws.id);
    await deleteWorkspaceData(ws.id);
  }
  await db.workspace_members.deleteMany({ user_id: userId });
  await db.api_keys.deleteMany({ user_id: userId });
  await db.usage_monthly.deleteMany({ user_id: userId });
  await db.sessions.deleteMany({ user_id: userId });
  await db.password_resets.deleteMany({ user_id: userId });
  await db.users.deleteOne({ id: userId });
  redirect("/admin/users?deleted=1");
}

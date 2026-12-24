import "server-only";
import { hashPassword, verifyPassword } from "../auth/password";
import { isDemoMode } from "../config";
import type { Collections } from "./index";
import { nextId, now } from "./index";

/**
 * Headless setup for platforms where the web installer can't run.
 * ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME  create (or promote) an administrator
 * DEMO_SEED=true                             sample data (hook left for later)
 */
export async function bootstrapFromEnv(collections: Collections): Promise<void> {
  await ensureAdminFromEnv(collections);
  if (process.env.DEMO_SEED === "true") {
    // Demo seed modules still expect the old Kysely API — skip until ported.
    console.warn("[bootstrap] DEMO_SEED requested but demo seed is not yet ported to MongoDB.");
  }
}

async function ensureAdminFromEnv(c: Collections): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 8) return;

  const ts = now();
  const existing = await c.users.findOne({ email });
  if (!existing) {
    try {
      const id = await nextId(c, "users");
      await c.users.insertOne({
        id,
        name: process.env.ADMIN_NAME?.trim() || "Administrator",
        email,
        password_hash: await hashPassword(password),
        role: "admin",
        status: "active",
        plan_id: null,
        plan_expires_at: null,
        stripe_customer_id: null,
        stripe_subscription_id: null,
        created_at: ts,
        updated_at: ts,
      });
    } catch {
      // Race: another instance created the account.
    }
    return;
  }

  const updates: Record<string, unknown> = {};
  if (existing.role !== "admin") updates.role = "admin";
  if (existing.status !== "active") updates.status = "active";
  if (isDemoMode() && !(await verifyPassword(password, existing.password_hash))) {
    updates.password_hash = await hashPassword(password);
  }
  if (Object.keys(updates).length) {
    updates.updated_at = ts;
    await c.users.updateOne({ id: existing.id }, { $set: updates });
  }
}

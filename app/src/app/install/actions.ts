"use server";

import { z } from "zod";
import { hashPassword } from "@/lib/auth/password";
import { isInstalled, markInstalled, writeConfig, type DbConfig } from "@/lib/config";
import { connectMongo, getDb, nextId, now, resetDb } from "@/lib/db";
import { updateSettings } from "@/lib/settings";

export interface InstallResult {
  ok: boolean;
  message: string;
}

const dbSchema = z.object({
  driver: z.literal("mongodb"),
  uri: z
    .string()
    .trim()
    .min(1, "Enter the MongoDB connection URI.")
    .refine(
      (v) => v.startsWith("mongodb://") || v.startsWith("mongodb+srv://"),
      "URI must start with mongodb:// or mongodb+srv://",
    ),
  database: z.string().trim().optional(),
});

function readDbConfig(formData: FormData): ReturnType<typeof dbSchema.safeParse> {
  return dbSchema.safeParse({
    driver: "mongodb",
    uri: formData.get("uri") || formData.get("mongodb_uri"),
    database: (formData.get("database") as string) || undefined,
  });
}

async function tryConnect(config: DbConfig): Promise<string | null> {
  try {
    const { client } = await connectMongo(config);
    await client.close();
    return null;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return `Could not connect to MongoDB: ${message}`;
  }
}

export async function testDatabase(formData: FormData): Promise<InstallResult> {
  if (isInstalled()) return { ok: false, message: "The application is already installed." };
  const parsed = readDbConfig(formData);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid database settings." };
  }
  const err = await tryConnect(parsed.data);
  if (err) return { ok: false, message: err };
  return { ok: true, message: "Connected to MongoDB successfully." };
}

export async function runInstall(formData: FormData): Promise<InstallResult> {
  if (isInstalled()) return { ok: false, message: "The application is already installed." };

  const parsed = readDbConfig(formData);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid database settings." };
  }

  const siteName = String(formData.get("site_name") || "Growth Hub").trim() || "Growth Hub";
  const siteUrl = String(formData.get("site_url") || "").trim().replace(/\/$/, "");
  const adminName = String(formData.get("admin_name") || "Administrator").trim() || "Administrator";
  const adminEmail = String(formData.get("admin_email") || "").trim().toLowerCase();
  const adminPassword = String(formData.get("admin_password") || "");

  if (!adminEmail || !adminEmail.includes("@")) {
    return { ok: false, message: "Enter a valid admin email." };
  }
  if (adminPassword.length < 8) {
    return { ok: false, message: "Admin password must be at least 8 characters." };
  }

  const err = await tryConnect(parsed.data);
  if (err) return { ok: false, message: err };

  writeConfig({
    db: parsed.data,
    installedAt: new Date().toISOString(),
  });
  await resetDb();

  try {
    const db = await getDb();
    const ts = now();
    const userId = await nextId(db, "users");
    await db.users.insertOne({
      id: userId,
      name: adminName,
      email: adminEmail,
      password_hash: await hashPassword(adminPassword),
      role: "admin",
      status: "active",
      plan_id: null,
      plan_expires_at: null,
      stripe_customer_id: null,
      stripe_subscription_id: null,
      created_at: ts,
      updated_at: ts,
    });

    await updateSettings({
      site_name: siteName,
      site_url: siteUrl,
      site_email: adminEmail,
    });

    markInstalled();
    return { ok: true, message: "Installation complete." };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { ok: false, message: `Install failed: ${message}` };
  }
}

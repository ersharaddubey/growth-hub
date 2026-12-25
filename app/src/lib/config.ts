import "server-only";
import fs from "node:fs";
import path from "node:path";

/**
 * Runtime configuration written by the web installer.
 * Database: MongoDB only (MySQL and SQLite removed).
 */

export type DbConfig = {
  driver: "mongodb";
  /** Full MongoDB connection URI, e.g. mongodb://user:pass@host:27017/growth-hub */
  uri: string;
  /** Database name (optional override if not in the URI path). */
  database?: string;
};

export interface AppConfig {
  db: DbConfig;
  installedAt: string;
}

export function storageDir(): string {
  return process.env.STORAGE_DIR
    ? path.resolve(process.env.STORAGE_DIR)
    : path.join(process.cwd(), "storage");
}

export function storagePath(...parts: string[]): string {
  return path.join(storageDir(), ...parts);
}

const CONFIG_FILE = () => storagePath("config.json");
const LOCK_FILE = () => storagePath("installed.lock");

function dbFromEnv(): DbConfig | null {
  const uri =
    process.env.MONGODB_URI ||
    process.env.DATABASE_URL ||
    process.env.MONGO_URL ||
    "";
  if (!uri) return null;
  if (!uri.startsWith("mongodb://") && !uri.startsWith("mongodb+srv://")) {
    return null;
  }
  return {
    driver: "mongodb",
    uri,
    database: process.env.DB_NAME || process.env.MONGODB_DB || undefined,
  };
}

let cached: AppConfig | null = null;

export function readConfig(): AppConfig | null {
  if (cached) return cached;
  let fileConfig: Partial<AppConfig> = {};
  try {
    fileConfig = JSON.parse(fs.readFileSync(CONFIG_FILE(), "utf8"));
  } catch {
    // No config yet
  }
  const db = dbFromEnv() ?? (fileConfig.db as DbConfig | undefined);
  if (!db || db.driver !== "mongodb" || !db.uri) return null;
  cached = { db, installedAt: fileConfig.installedAt ?? "" };
  return cached;
}

export function writeConfig(config: AppConfig): void {
  fs.mkdirSync(storageDir(), { recursive: true });
  let existing: Record<string, unknown> = {};
  try {
    existing = JSON.parse(fs.readFileSync(CONFIG_FILE(), "utf8"));
  } catch {
    // No config yet
  }
  fs.writeFileSync(CONFIG_FILE(), JSON.stringify({ ...existing, ...config }, null, 2), {
    mode: 0o600,
  });
  cached = null;
}

export function isInstalled(): boolean {
  return fs.existsSync(LOCK_FILE()) || process.env.APP_INSTALLED === "true";
}

export function markInstalled(): void {
  fs.writeFileSync(LOCK_FILE(), new Date().toISOString());
}

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

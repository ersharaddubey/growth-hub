import "server-only";
import { getDb } from "./db";

/**
 * Every configurable option with its default value. Values are stored as
 * strings in the `settings` collection; the type of the default decides how the
 * stored value is parsed.
 */
export const SETTING_DEFAULTS = {
  site_name: "Growth Hub",
  site_tagline: "Plan, approve and publish social posts everywhere",
  site_url: "",
  site_email: "support@example.com",
  logo: "",
  logo_dark: "",
  favicon: "",
  footer_text: "Social media scheduling, approvals and analytics for creators, teams and agencies.",
  copyright_text: "© {year} {site_name}. All rights reserved.",
  primary_color: "#4338ca",
  default_theme: "system",
  home_hero_title: "Plan once. Publish everywhere. On time.",
  home_hero_subtitle:
    "Write a post once, adapt it for every network, get it approved and let the queue publish it at the right time, with first comments, threads and analytics built in.",
  show_stats_on_home: true,
  meta_title: "Growth Hub — Social Media Scheduler for Teams & Agencies",
  meta_description:
    "Schedule posts to Facebook, Instagram, Threads, X, LinkedIn, YouTube, Bluesky, Mastodon, Telegram and Discord with a calendar, queue slots, approvals, first comments and analytics.",
  og_image: "",
  google_site_verification: "",
  bing_site_verification: "",
  robots_extra: "",
  title_separator: " | ",
  branding_text: "Powered by Growth Hub",
  branding_url: "",
  lazy_scheduler: true,
  ai_provider: "none",
  ai_base_url: "https://api.openai.com/v1",
  ai_api_key: "",
  ai_model: "",
  ai_anthropic_key: "",
  ai_anthropic_model: "claude-opus-5-5",
  ai_max_tokens: 1024,
  ai_rate_per_minute: 10,
  rss_min_interval_minutes: 15,
  rss_max_items_per_run: 10,
  rss_max_feeds: 20,
  recycle_enabled: true,
  metrics_enabled: true,
  metrics_days: 30,
  metrics_batch_size: 50,
  storage_driver: "local",
  s3_endpoint: "",
  s3_region: "us-east-1",
  s3_bucket: "",
  s3_access_key: "",
  s3_secret_key: "",
  s3_public_url: "",
  s3_path_style: false,
  blob_token: "",
  media_max_image_mb: 20,
  media_max_video_mb: 500,
  media_quota_mb: 0,
  meta_app_id: "",
  meta_app_secret: "",
  meta_config_id: "",
  instagram_app_id: "",
  instagram_app_secret: "",
  threads_app_id: "",
  threads_app_secret: "",
  x_client_id: "",
  x_client_secret: "",
  linkedin_client_id: "",
  linkedin_client_secret: "",
  google_client_id: "",
  google_client_secret: "",
  youtube_client_id: "",
  youtube_client_secret: "",
  telegram_bot_token: "",
  stripe_secret_key: "",
  stripe_webhook_secret: "",
  stripe_publishable_key: "",
  paypal_client_id: "",
  paypal_client_secret: "",
  razorpay_key_id: "",
  razorpay_key_secret: "",
  smtp_host: "",
  smtp_port: 587,
  smtp_user: "",
  smtp_pass: "",
  smtp_from: "",
  smtp_secure: false,
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;
export type Settings = { [K in SettingKey]: (typeof SETTING_DEFAULTS)[K] };

const SECRET_KEYS: SettingKey[] = [
  "ai_api_key",
  "ai_anthropic_key",
  "s3_secret_key",
  "blob_token",
  "meta_app_secret",
  "instagram_app_secret",
  "threads_app_secret",
  "x_client_secret",
  "linkedin_client_secret",
  "google_client_secret",
  "stripe_secret_key",
  "stripe_webhook_secret",
  "paypal_client_secret",
  "razorpay_key_secret",
  "smtp_pass",
];

const globalForSettings = globalThis as unknown as { __growthHubSettings?: Settings };

function parse<K extends SettingKey>(key: K, raw: string | null): Settings[K] {
  const fallback = SETTING_DEFAULTS[key];
  if (raw === null || raw === undefined) return fallback;
  if (typeof fallback === "boolean") return (raw === "1" || raw === "true") as Settings[K];
  if (typeof fallback === "number") {
    const n = Number(raw);
    return (Number.isFinite(n) ? n : fallback) as Settings[K];
  }
  return raw as Settings[K];
}

export async function getSettings(): Promise<Settings> {
  if (globalForSettings.__growthHubSettings) return globalForSettings.__growthHubSettings;
  const db = await getDb();
  const rows = await db.settings.find({}).toArray();
  const settings: Settings = { ...SETTING_DEFAULTS };
  const record = settings as Record<string, unknown>;
  for (const row of rows) {
    if (row.key in SETTING_DEFAULTS) {
      record[row.key] = parse(row.key as SettingKey, row.value);
    }
  }
  globalForSettings.__growthHubSettings = settings;
  return settings;
}

function serialize(value: unknown): string {
  if (typeof value === "boolean") return value ? "1" : "0";
  return String(value ?? "");
}

export async function updateSettings(values: Partial<Settings>): Promise<void> {
  const db = await getDb();
  for (const [key, value] of Object.entries(values)) {
    if (!(key in SETTING_DEFAULTS)) continue;
    const serialized = serialize(value);
    await db.settings.updateOne(
      { key },
      { $set: { key, value: serialized } },
      { upsert: true },
    );
  }
  clearSettingsCache();
}

export function clearSettingsCache(): void {
  globalForSettings.__growthHubSettings = undefined;
}

/** Replace `{site_name}`, `{site_email}` and `{year}` placeholders. */
export function fillPlaceholders(text: string, settings: Settings): string {
  return text
    .replaceAll("{site_name}", settings.site_name)
    .replaceAll("{site_email}", settings.site_email)
    .replaceAll("{year}", String(new Date().getFullYear()));
}

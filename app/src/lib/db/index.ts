import "server-only";
import { MongoClient, type Db, type Collection, type Document } from "mongodb";
import { readConfig, type DbConfig } from "../config";
import { bootstrapFromEnv } from "./bootstrap";
import { ensureIndexes } from "./indexes";
import type {
  SettingsDoc,
  UserDoc,
  SessionDoc,
  PasswordResetDoc,
  PlanDoc,
  PaymentDoc,
  PageDoc,
  ContactMessageDoc,
  LanguageDoc,
  TranslationDoc,
  BlogPostDoc,
  WorkspaceDoc,
  WorkspaceMemberDoc,
  WorkspaceInviteDoc,
  ChannelDoc, ChannelGroupDoc,
  PostDoc,
  PostTargetDoc,
  MediaFolderDoc,
  MediaDoc,
  RssFeedDoc,
  RssItemDoc,
  ShortLinkDoc,
  LinkClicksDailyDoc,
  PostMetricsDoc,
  PlatformUsageDailyDoc,
  ApprovalLinkDoc,
  PostCommentDoc,
  PostAttemptDoc,
  ApiKeyDoc,
  UsageMonthlyDoc,
  NotifyChannelDoc,
  AlertLogDoc,
  ConnectSessionDoc,
  MastodonAppDoc,
  DataDeletionRequestDoc,
} from "./types";

export type { Database } from "./schema";
export * from "./types";

export interface Collections {
  settings: Collection<SettingsDoc>;
  users: Collection<UserDoc>;
  sessions: Collection<SessionDoc>;
  password_resets: Collection<PasswordResetDoc>;
  plans: Collection<PlanDoc>;
  payments: Collection<PaymentDoc>;
  pages: Collection<PageDoc>;
  contact_messages: Collection<ContactMessageDoc>;
  languages: Collection<LanguageDoc>;
  translations: Collection<TranslationDoc>;
  blog_posts: Collection<BlogPostDoc>;
  workspaces: Collection<WorkspaceDoc>;
  workspace_members: Collection<WorkspaceMemberDoc>;
  workspace_invites: Collection<WorkspaceInviteDoc>;
  channels: Collection<ChannelDoc>;
  channel_groups: Collection<ChannelGroupDoc>;
  posts: Collection<PostDoc>;
  post_targets: Collection<PostTargetDoc>;
  media_folders: Collection<MediaFolderDoc>;
  media: Collection<MediaDoc>;
  rss_feeds: Collection<RssFeedDoc>;
  rss_items: Collection<RssItemDoc>;
  short_links: Collection<ShortLinkDoc>;
  link_clicks_daily: Collection<LinkClicksDailyDoc>;
  post_metrics: Collection<PostMetricsDoc>;
  platform_usage_daily: Collection<PlatformUsageDailyDoc>;
  approval_links: Collection<ApprovalLinkDoc>;
  post_comments: Collection<PostCommentDoc>;
  post_attempts: Collection<PostAttemptDoc>;
  api_keys: Collection<ApiKeyDoc>;
  usage_monthly: Collection<UsageMonthlyDoc>;
  notify_channels: Collection<NotifyChannelDoc>;
  alert_log: Collection<AlertLogDoc>;
  connect_sessions: Collection<ConnectSessionDoc>;
  mastodon_apps: Collection<MastodonAppDoc>;
  data_deletion_requests: Collection<DataDeletionRequestDoc>;
  counters: Collection<{ _id: string; seq: number }>;
}

interface DbState {
  client: MongoClient;
  db: Db;
  collections: Collections;
  ready: Promise<void> | null;
}

const globalForDb = globalThis as unknown as {
  __growthHubMongo?: DbState;
  __growthHubMongoInit?: Promise<DbState>;
};

// "queuezen" stays as the fallback database name: changing it would hide the data of existing installs.
function dbNameFromUri(uri: string, override?: string): string {
  if (override) return override;
  try {
    const u = new URL(uri);
    const name = u.pathname.replace(/^\//, "").split("?")[0];
    return name || "queuezen";
  } catch {
    return "queuezen";
  }
}

function bindCollections(db: Db): Collections {
  const col = <T extends Document>(name: string) => db.collection<T>(name);
  return {
    settings: col<SettingsDoc>("settings"),
    users: col<UserDoc>("users"),
    sessions: col<SessionDoc>("sessions"),
    password_resets: col<PasswordResetDoc>("password_resets"),
    plans: col<PlanDoc>("plans"),
    payments: col<PaymentDoc>("payments"),
    pages: col<PageDoc>("pages"),
    contact_messages: col<ContactMessageDoc>("contact_messages"),
    languages: col<LanguageDoc>("languages"),
    translations: col<TranslationDoc>("translations"),
    blog_posts: col<BlogPostDoc>("blog_posts"),
    workspaces: col<WorkspaceDoc>("workspaces"),
    workspace_members: col<WorkspaceMemberDoc>("workspace_members"),
    workspace_invites: col<WorkspaceInviteDoc>("workspace_invites"),
    channels: col<ChannelDoc>("channels"),
    channel_groups: col<ChannelGroupDoc>("channel_groups"),
    posts: col<PostDoc>("posts"),
    post_targets: col<PostTargetDoc>("post_targets"),
    media_folders: col<MediaFolderDoc>("media_folders"),
    media: col<MediaDoc>("media"),
    rss_feeds: col<RssFeedDoc>("rss_feeds"),
    rss_items: col<RssItemDoc>("rss_items"),
    short_links: col<ShortLinkDoc>("short_links"),
    link_clicks_daily: col<LinkClicksDailyDoc>("link_clicks_daily"),
    post_metrics: col<PostMetricsDoc>("post_metrics"),
    platform_usage_daily: col<PlatformUsageDailyDoc>("platform_usage_daily"),
    approval_links: col<ApprovalLinkDoc>("approval_links"),
    post_comments: col<PostCommentDoc>("post_comments"),
    post_attempts: col<PostAttemptDoc>("post_attempts"),
    api_keys: col<ApiKeyDoc>("api_keys"),
    usage_monthly: col<UsageMonthlyDoc>("usage_monthly"),
    notify_channels: col<NotifyChannelDoc>("notify_channels"),
    alert_log: col<AlertLogDoc>("alert_log"),
    connect_sessions: col<ConnectSessionDoc>("connect_sessions"),
    mastodon_apps: col<MastodonAppDoc>("mastodon_apps"),
    data_deletion_requests: col<DataDeletionRequestDoc>("data_deletion_requests"),
    counters: col<{ _id: string; seq: number }>("counters"),
  };
}

export async function connectMongo(config: DbConfig): Promise<{ client: MongoClient; db: Db }> {
  const client = new MongoClient(config.uri, {
    maxPoolSize: process.env.VERCEL ? 5 : 20,
    serverSelectionTimeoutMS: 10_000,
  });
  await client.connect();
  const name = dbNameFromUri(config.uri, config.database);
  const db = client.db(name);
  await db.command({ ping: 1 });
  return { client, db };
}

/** Next auto-increment id for a collection (atomic). */
export async function nextId(collections: Collections, name: string): Promise<number> {
  const result = await collections.counters.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" },
  );
  return result?.seq ?? 1;
}

export async function getDb(): Promise<Collections> {
  let state = globalForDb.__growthHubMongo;
  if (!state) {
    const config = readConfig();
    if (!config) throw new Error("Growth Hub is not installed. Open /install to finish setup.");
    globalForDb.__growthHubMongoInit ??= connectMongo(config.db)
      .then(({ client, db }) => {
        const created: DbState = {
          client,
          db,
          collections: bindCollections(db),
          ready: null,
        };
        globalForDb.__growthHubMongo = created;
        return created;
      })
      .finally(() => {
        globalForDb.__growthHubMongoInit = undefined;
      });
    state = await globalForDb.__growthHubMongoInit;
  }
  if (!state.ready) {
    state.ready = ensureIndexes(state.collections)
      .then(() => (isBuildPhase() ? undefined : bootstrapFromEnv(state.collections)))
      .catch((err) => {
        state.ready = null;
        throw err;
      });
  }
  await state.ready;
  return state.collections;
}

/** True inside `next build`. */
export function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

export function dbDriver(): "mongodb" | null {
  return globalForDb.__growthHubMongo ? "mongodb" : readConfig()?.db.driver ?? null;
}

export async function resetDb(): Promise<void> {
  const state = globalForDb.__growthHubMongo;
  globalForDb.__growthHubMongo = undefined;
  await state?.client.close().catch(() => undefined);
}

export const now = () => new Date().toISOString();
export const today = () => new Date().toISOString().slice(0, 10);

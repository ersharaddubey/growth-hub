/**
 * Compatibility re-exports.
 * Prefer importing from `./types` or `@/lib/db`.
 * Kysely table types removed — MongoDB collections only.
 */

export type {
  User,
  Plan,
  Payment,
  Page,
  ContactMessage,
  Language,
  BlogPost,
  WorkspaceRow,
  WorkspaceMemberRow,
  WorkspaceInviteRow,
  ChannelRow,
  PostRow,
  PostTargetRow,
  MediaRow,
  MediaFolderRow,
  RssFeedRow,
  ShortLinkRow,
  PostMetricsRow,
  ApprovalLinkRow,
  PostCommentRow,
  ApiKey,
  NotifyChannelRow,
  NewUser,
  UserUpdate,
  UserDoc,
  SessionDoc,
  SettingsDoc,
} from "./types";

/** @deprecated Empty placeholder so residual `Database` type imports compile while queries are migrated. */
export type Database = Record<string, never>;

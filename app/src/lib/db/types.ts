/** Document shapes for MongoDB collections. See MONGODB_MIGRATION.md */
export interface SettingsDoc { key: string; value: string | null; }
export interface UserDoc {
  id: number; name: string; email: string; password_hash: string;
  role: "user" | "admin"; status: "active" | "banned";
  plan_id: number | null; plan_expires_at: string | null;
  stripe_customer_id: string | null; stripe_subscription_id: string | null;
  created_at: string; updated_at: string;
}
export interface SessionDoc {
  id: string; user_id: number; expires_at: string;
  ip: string | null; user_agent: string | null; created_at: string;
}
export interface PasswordResetDoc {
  token_hash: string; user_id: number; expires_at: string; created_at: string;
}
export interface PlanDoc {
  id: number; name: string; description: string | null;
  price_monthly: number; price_yearly: number; features: string | null;
  max_channels: number; max_scheduled_monthly: number; max_members: number;
  max_x_posts_monthly: number; allow_ai: number; allow_rss: number; allow_api: number;
  allow_white_label: number; remove_branding: number; max_ai_monthly: number;
  is_free: number; is_active: number; is_featured: number; sort_order: number; created_at: string;
}
export interface PaymentDoc {
  id: number; user_id: number; plan_id: number; amount: number; currency: string;
  billing_cycle: "monthly" | "yearly"; provider: "stripe" | "paypal" | "razorpay" | "offline";
  provider_ref: string; status: "pending" | "paid" | "rejected" | "refunded";
  note: string | null; created_at: string;
}
export interface PageDoc {
  id: number; slug: string; title: string; content: string;
  meta_description: string | null; is_published: number; show_in_footer: number;
  created_at: string; updated_at: string;
}
export interface ContactMessageDoc {
  id: number; name: string; email: string; subject: string; message: string;
  ip: string | null; is_read: number; created_at: string;
}
export interface LanguageDoc {
  code: string; name: string; native_name: string; direction: "ltr" | "rtl";
  is_active: number; sort_order: number;
}
export interface TranslationDoc { lang: string; key: string; value: string; }
export interface BlogPostDoc {
  id: number; slug: string; title: string; excerpt: string | null; content: string;
  cover_image: string | null; meta_description: string | null;
  status: "draft" | "published"; published_at: string | null; views: number;
  created_at: string; updated_at: string;
}
export interface WorkspaceDoc {
  id: number; owner_id: number; name: string; timezone: string; settings: string;
  is_personal: number; recycle_settings: string | null; created_at: string; updated_at: string;
}
export interface WorkspaceMemberDoc {
  id: number; workspace_id: number; user_id: number;
  role: "owner" | "admin" | "editor" | "approver" | "viewer"; created_at: string;
}
export interface WorkspaceInviteDoc {
  id: number; workspace_id: number; email: string;
  role: "admin" | "editor" | "approver" | "viewer"; token_hash: string;
  invited_by: number; expires_at: string; created_at: string;
}
export interface ChannelDoc {
  id: number; workspace_id: number; platform: string; external_id: string; name: string;
  handle: string; avatar_url: string | null; profile_url: string | null; credentials: string;
  token_expires_at: string | null; status: "active" | "expired" | "error" | "disconnected";
  last_error: string | null; last_checked_at: string | null; settings: string; queue_slots: string;
  meta: string; connected_by: number | null; queue_paused: number; created_at: string; updated_at: string;
}
export interface ChannelGroupDoc {
  id: number; workspace_id: number; name: string; channel_ids: number[];
  first_comment: string; created_at: string; updated_at: string;
}
export interface PostDoc {
  id: number; workspace_id: number; author_id: number | null;
  status: "draft" | "pending_approval" | "approved" | "scheduled" | "publishing" | "published" | "partially_failed" | "failed";
  scheduled_at: string | null; content: string; labels: string;
  source: "manual" | "rss" | "csv" | "api" | "recycle"; source_ref: string | null;
  is_evergreen: number; recycle_count: number; last_recycled_at: string | null;
  approved_by: number | null; approved_at: string | null; published_at: string | null;
  created_at: string; updated_at: string;
}
export interface PostTargetDoc {
  id: number; post_id: number; workspace_id: number; channel_id: number; platform: string;
  override: string;
  status: "pending" | "scheduled" | "claimed" | "uploading" | "container_created" | "publishing" | "published" | "failed" | "needs_reauth" | "cancelled";
  scheduled_at: string | null; next_attempt_at: string | null; attempts: number;
  lease_until: string | null; lease_token: string | null; external_id: string | null;
  container_id: string | null; upload_state: string; permalink: string | null;
  published_at: string | null; error: string | null; error_kind: string | null;
  quota_month: string | null; created_at: string; updated_at: string;
}
export interface MediaFolderDoc {
  id: number; workspace_id: number; parent_id: number | null; name: string; created_at: string;
}
export interface MediaDoc {
  id: number; workspace_id: number; folder_id: number | null; uploaded_by: number | null;
  storage: string; storage_key: string; url: string; filename: string; mime: string;
  kind: "image" | "gif" | "video"; size: number; width: number | null; height: number | null;
  duration: number | null; alt_text: string; thumbnail_url: string | null; created_at: string;
}
export interface RssFeedDoc {
  id: number; workspace_id: number; url: string; title: string; channel_ids: string; template: string;
  mode: string; ai_rewrite: number; interval_minutes: number; status: string;
  last_checked_at: string | null; next_check_at: string; etag: string | null; last_modified: string | null;
  last_error: string | null; created_by: number | null; options: string | null; items_posted: number;
  created_at: string; updated_at: string;
}
export interface RssItemDoc {
  id: number; feed_id: number; guid_hash: string; guid: string; url: string | null; title: string | null;
  published_at: string | null; post_id: number | null; created_at: string;
}
export interface ShortLinkDoc {
  id: number; workspace_id: number; code: string; url: string; title: string; utm: string;
  post_id: number | null; channel_id: number | null; clicks: number; last_clicked_at: string | null; created_at: string;
}
export interface LinkClicksDailyDoc { link_id: number; day: string; clicks: number; }
export interface PostMetricsDoc {
  id: number; target_id: number; post_id: number; channel_id: number; workspace_id: number; fetched_at: string;
  views: number | null; impressions: number | null; reach: number | null; likes: number | null;
  comments: number | null; shares: number | null; saves: number | null; clicks: number | null; quotes: number | null;
}
export interface PlatformUsageDailyDoc {
  platform: string; day: string; posts: number; uploads: number;
  api_calls: number; errors: number; cost_micros: number;
}
export interface ApprovalLinkDoc {
  id: number; workspace_id: number; token_hash: string; post_ids: string | null;
  range_from: string | null; range_to: string | null; password_hash: string | null;
  label: string; created_by: number | null; expires_at: string;
  revoked_at: string | null; last_viewed_at: string | null; created_at: string;
}
export interface PostCommentDoc {
  id: number; post_id: number; workspace_id: number; user_id: number | null; author_name: string;
  kind: "note" | "approved" | "rejected" | "system"; body: string; created_at: string;
}
export interface PostAttemptDoc {
  id: number; target_id: number; post_id: number; workspace_id: number; channel_id: number;
  attempt: number; outcome: string; error: string | null; error_kind: string | null;
  started_at: string; duration_ms: number;
}
export interface ApiKeyDoc {
  id: number; workspace_id: number; user_id: number; name: string; key_hash: string; prefix: string;
  last_used_at: string | null; created_at: string;
}
export interface UsageMonthlyDoc {
  user_id: number; month: string; posts_scheduled: number; x_posts: number; ai_requests: number;
  quota_alerts?: string | null;
}
export interface NotifyChannelDoc {
  id: number; workspace_id: number; created_by: number | null; type: string; name: string; config: string;
  events: string; is_active: number; created_at: string; updated_at: string;
}
export interface AlertLogDoc {
  id: number; workspace_id: number | null; post_id: number | null; channel_id: number | null;
  event: string; ok: number; error: string | null; created_at: string;
}
export interface ConnectSessionDoc {
  id: number; token_hash: string; user_id: number; workspace_id: number; platform: string;
  payload: string; expires_at: string; created_at: string;
}
export interface MastodonAppDoc {
  id: number; instance: string; redirect_hash: string; client_id: string; client_secret: string; created_at: string;
}
export interface DataDeletionRequestDoc {
  id: number; code: string; platform: string; external_user_id: string; channels_deleted: number;
  status: "received" | "completed"; created_at: string; completed_at: string | null;
}
export type User = UserDoc;
export type Plan = PlanDoc;
export type Payment = PaymentDoc;
export type Page = PageDoc;
export type ContactMessage = ContactMessageDoc;
export type Language = LanguageDoc;
export type BlogPost = BlogPostDoc;
export type WorkspaceRow = WorkspaceDoc;
export type WorkspaceMemberRow = WorkspaceMemberDoc;
export type WorkspaceInviteRow = WorkspaceInviteDoc;
export type ChannelRow = ChannelDoc;
export type PostRow = PostDoc;
export type PostTargetRow = PostTargetDoc;
export type MediaRow = MediaDoc;
export type MediaFolderRow = MediaFolderDoc;
export type RssFeedRow = RssFeedDoc;
export type ShortLinkRow = ShortLinkDoc;
export type PostMetricsRow = PostMetricsDoc;
export type ApprovalLinkRow = ApprovalLinkDoc;
export type PostCommentRow = PostCommentDoc;
export type ApiKey = ApiKeyDoc;
export type NotifyChannelRow = NotifyChannelDoc;
export type NewUser = Omit<UserDoc, "id"> & { id?: number };
export type UserUpdate = Partial<Omit<UserDoc, "id">>;

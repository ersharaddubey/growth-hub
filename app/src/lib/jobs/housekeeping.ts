import "server-only";
import { cleanupExpiredSessions } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import type { Job } from "./index";
import { isDue, scheduleNext } from "./shared";

/**
 * housekeeping (hourly): expired sessions and password reset links, expired workspace invites,
 * approval links expired for more than 30 days, and notification log rows older than 90 days.
 */

const INTERVAL_MS = 60 * 60_000;
const ALERT_LOG_DAYS = 90;
const APPROVAL_LINK_GRACE_DAYS = 30;

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

export const housekeepingJob: Job = {
  name: "housekeeping",
  async run(ctx) {
    if (!(await isDue("housekeeping", ctx))) return 0;
    const db = await getDb();
    await cleanupExpiredSessions();
    const results = await Promise.all([
      db.alert_log.deleteMany({ created_at: { $lt: ago(ALERT_LOG_DAYS) } }),
      db.workspace_invites.deleteMany({ expires_at: { $lt: new Date().toISOString() } }),
      // $lt on a string never matches null, so links without an expiry are kept.
      db.approval_links.deleteMany({ expires_at: { $lt: ago(APPROVAL_LINK_GRACE_DAYS) } }),
    ]);
    await scheduleNext("housekeeping", INTERVAL_MS);
    return results.reduce((n, r) => n + r.deletedCount, 0);
  },
};

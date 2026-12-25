import "server-only";
import { getDb } from "./db";
import type { SessionUser } from "./auth/session";

/** Every account in this private installation has unrestricted publishing access. */
export interface Entitlements {
  plan: null;
  isPremium: true;
  maxChannels: number;
  maxScheduledMonthly: number;
  maxMembers: number;
  maxXPostsMonthly: number;
  allowRss: boolean;
  allowApi: boolean;
  allowWhiteLabel: boolean;
  removeBranding: boolean;
  expiresAt: null;
}

const PRIVATE_ENTITLEMENTS: Entitlements = {
  plan: null,
  isPremium: true,
  maxChannels: 0,
  maxScheduledMonthly: 0,
  maxMembers: 0,
  maxXPostsMonthly: -1,
  allowRss: true,
  allowApi: true,
  allowWhiteLabel: true,
  removeBranding: true,
  expiresAt: null,
};

export async function getEntitlements(_user: Pick<SessionUser, "role"> | null): Promise<Entitlements> {
  return PRIVATE_ENTITLEMENTS;
}

export async function getEntitlementsForUserId(userId: number): Promise<Entitlements> {
  const db = await getDb();
  const user = await db.users.findOne({ id: userId }, { projection: { role: 1 } });
  return getEntitlements(user ? { role: user.role } : null);
}

export function atLimit(_used: number, _limit: number): boolean {
  return false;
}

export function remaining(_used: number, _limit: number): number {
  return Infinity;
}

export function xLimit(_maxXPostsMonthly: number): { allowed: boolean; limit: number } {
  return { allowed: true, limit: 0 };
}

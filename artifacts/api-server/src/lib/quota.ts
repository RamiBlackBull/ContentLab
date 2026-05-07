import { and, eq, gte, sql } from "drizzle-orm";
import { db, generationsTable } from "@workspace/db";
import type { User } from "@workspace/db";

export const TRIAL_DAYS = 7;
export const DAILY_LIMIT = 2;

export interface QuotaStatus {
  trialStartedAt: string;
  trialDaysLeft: number;
  generationsToday: number;
  dailyLimit: number;
  hasSubscription: boolean;
  canGenerate: boolean;
  blockReason: "trial_expired" | "daily_limit" | null;
}

export async function computeQuota(user: User): Promise<QuotaStatus> {
  const trialStart = user.trialStartedAt;
  const elapsedMs = Date.now() - trialStart.getTime();
  const elapsedDays = Math.floor(elapsedMs / (1000 * 60 * 60 * 24));
  const trialDaysLeft = Math.max(0, TRIAL_DAYS - elapsedDays);

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(generationsTable)
    .where(
      and(
        eq(generationsTable.userId, user.id),
        gte(generationsTable.createdAt, startOfDay),
      ),
    );
  const generationsToday = row?.count ?? 0;

  const trialExpired = trialDaysLeft <= 0;
  const overLimit = generationsToday >= DAILY_LIMIT;

  let canGenerate = true;
  let blockReason: QuotaStatus["blockReason"] = null;
  if (user.hasSubscription) {
    canGenerate = true;
  } else if (trialExpired) {
    canGenerate = false;
    blockReason = "trial_expired";
  } else if (overLimit) {
    canGenerate = false;
    blockReason = "daily_limit";
  }

  return {
    trialStartedAt: trialStart.toISOString(),
    trialDaysLeft,
    generationsToday,
    dailyLimit: DAILY_LIMIT,
    hasSubscription: user.hasSubscription,
    canGenerate,
    blockReason,
  };
}

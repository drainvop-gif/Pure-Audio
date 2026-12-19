import { prisma } from "../config/prisma.js";
import { isDemoMode } from "../config/env.js";
import { findDevUser, getDevUsage, serializeDevProfile } from "./devStore.js";
import { FREE_DAILY_LIMIT, FREE_MAX_DURATION_SECONDS, nextLagosMidnight } from "../utils/dates.js";

export async function resetUsageIfNeeded(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.usageResetAt > new Date()) return user;

  return prisma.user.update({
    where: { id: userId },
    data: {
      dailyUsageCount: 0,
      usageResetAt: nextLagosMidnight()
    }
  });
}

export async function getUsage(userId: string) {
  let user;
  try {
    user = await resetUsageIfNeeded(userId);
  } catch (error) {
    if (!isDemoMode) throw error;
    const devUser = findDevUser(userId);
    if (devUser) return getDevUsage(devUser);
    throw error;
  }

  const isPremium = user.subscriptionTier === "premium" && user.subscriptionStatus === "active";

  return {
    tier: user.subscriptionTier,
    usedToday: user.dailyUsageCount,
    dailyLimit: isPremium ? null : FREE_DAILY_LIMIT,
    remainingToday: isPremium ? null : Math.max(FREE_DAILY_LIMIT - user.dailyUsageCount, 0),
    maxFreeDurationSeconds: FREE_MAX_DURATION_SECONDS,
    resetAt: user.usageResetAt.toISOString()
  };
}

export async function serializeProfile(userId: string) {
  let user;
  try {
    user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { whatsappAccount: true }
    });
  } catch (error) {
    if (!isDemoMode) throw error;
    const devUser = findDevUser(userId);
    if (devUser) return serializeDevProfile(devUser);
    throw error;
  }

  return {
    id: user.id,
    phone: user.phone,
    displayName: user.displayName,
    subscriptionTier: user.subscriptionTier,
    subscriptionStatus: user.subscriptionStatus,
    whatsappStatus: user.whatsappAccount?.status ?? "not_connected"
  };
}

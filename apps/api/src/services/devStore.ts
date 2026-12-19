import { FREE_DAILY_LIMIT, FREE_MAX_DURATION_SECONDS, nextLagosMidnight } from "../utils/dates.js";

interface DevOtp {
  id: string;
  phone: string;
  code: string;
  expiresAt: Date;
  consumedAt?: Date;
  userId?: string;
  attemptCount: number;
}

interface DevUser {
  id: string;
  phone: string;
  displayName: string | null;
  subscriptionTier: "free" | "premium";
  subscriptionStatus: "inactive" | "active" | "past_due" | "cancelled";
  dailyUsageCount: number;
  usageResetAt: Date;
  whatsappStatus: "not_connected" | "pending" | "connected" | "failed";
}

interface DevConversion {
  id: string;
  userId: string;
  fileName: string;
  sourceVideoUrl: string;
  outputAudioUrl: string | null;
  durationSeconds: number;
  status: "queued" | "processing" | "completed" | "failed";
  sendStatus: "not_sent" | "sending" | "sent" | "failed";
  providerMessageId: string | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface DevPayment {
  id: string;
  userId: string;
  amount: number;
  currency: string;
  reference: string;
  status: "initialized" | "success" | "failed" | "underpaid" | "overpaid";
  provider: "kora";
  metadata: { plan: string };
  createdAt: Date;
  updatedAt: Date;
}

const otps = new Map<string, DevOtp>();
const users = new Map<string, DevUser>();
const conversions = new Map<string, DevConversion>();
const payments = new Map<string, DevPayment>();

function devUserId(phone: string) {
  return `dev_${Buffer.from(phone).toString("base64url")}`;
}

export function saveDevOtp(phone: string, code: string) {
  otps.set(phone, {
    id: `dev-activation-${Date.now()}`,
    phone,
    code,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    attemptCount: 0
  });
}

export function createDevWhatsAppActivation(phone: string, code: string) {
  const activation = {
    id: `dev-activation-${Date.now()}`,
    phone,
    code,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    attemptCount: 0
  };
  otps.set(activation.id, activation);
  return activation;
}

export function completeDevWhatsAppActivation(activationId: string, senderPhone?: string) {
  const activation = otps.get(activationId);
  if (!activation || activation.consumedAt || activation.expiresAt <= new Date()) return null;
  const actualPhone = senderPhone && senderPhone.trim().length > 0 ? senderPhone.trim() : activation.phone;
  activation.phone = actualPhone;
  const user = upsertDevUser(actualPhone);
  activation.consumedAt = new Date();
  activation.userId = user.id;
  setDevWhatsAppStatus(user.id, "connected");
  return user;
}

export function getDevWhatsAppActivationResult(activationId: string) {
  const activation = otps.get(activationId);
  if (!activation) return { status: "expired" as const };
  if (activation.expiresAt <= new Date()) return { status: "expired" as const };
  if (!activation.consumedAt || !activation.userId) return { status: "pending" as const };
  const user = users.get(activation.userId);
  return user ? { status: "verified" as const, user } : { status: "expired" as const };
}

export function completeDevWhatsAppActivationByMessage(senderPhone: string, message: string) {
  const match = message.match(/Activation Code:\s*<([^>]+)>/i) ?? message.match(/Activation Code:\s*([A-Za-z0-9_-]+)/i);
  const code = match?.[1]?.trim();
  if (!code) return null;

  const activation = Array.from(otps.values()).find((candidate) => (
    candidate.code === code &&
    !candidate.consumedAt &&
    candidate.expiresAt > new Date()
  ));
  if (!activation) return null;
  return completeDevWhatsAppActivation(activation.id, senderPhone);
}

export function verifyDevOtp(phone: string, code: string) {
  const otp = otps.get(phone);
  if (!otp || otp.consumedAt || otp.expiresAt <= new Date()) return { ok: false as const, reason: "expired" };
  if (otp.attemptCount >= 5) return { ok: false as const, reason: "locked" };

  if (otp.code !== code) {
    otp.attemptCount += 1;
    return { ok: false as const, reason: "invalid" };
  }

  otp.consumedAt = new Date();
  return { ok: true as const, user: upsertDevUser(phone) };
}

export function upsertDevUser(phone: string) {
  const digits = (phone || "").replace(/\D/g, "");
  const cleanPhone = phone && phone.startsWith("+")
    ? phone
    : digits.length >= 8
      ? `+${digits}`
      : "+2348145252265";

  const id = devUserId(cleanPhone);
  const existing = users.get(id);
  if (existing) {
    existing.phone = cleanPhone;
    return existing;
  }

  const user: DevUser = {
    id,
    phone: cleanPhone,
    displayName: null,
    subscriptionTier: "free",
    subscriptionStatus: "inactive",
    dailyUsageCount: 0,
    usageResetAt: nextLagosMidnight(),
    whatsappStatus: "connected"
  };
  users.set(id, user);
  return user;
}

export function findDevUser(id: string) {
  return users.get(id) ?? null;
}

export function setDevWhatsAppStatus(userId: string, status: DevUser["whatsappStatus"]) {
  const user = users.get(userId);
  if (!user) return null;
  user.whatsappStatus = status;
  return {
    id: `dev-wa-${userId}`,
    userId,
    wabaId: "dev-waba",
    phoneNumberId: "dev-phone-number",
    businessId: "dev-business",
    status,
    accessTokenEncrypted: "dev-token",
    createdAt: new Date(),
    updatedAt: new Date()
  };
}

export function serializeDevProfile(user: DevUser) {
  return {
    id: user.id,
    phone: user.phone,
    displayName: user.displayName,
    subscriptionTier: user.subscriptionTier,
    subscriptionStatus: user.subscriptionStatus,
    whatsappStatus: user.whatsappStatus
  };
}

export function getDevUsage(user: DevUser) {
  if (user.usageResetAt <= new Date()) {
    user.dailyUsageCount = 0;
    user.usageResetAt = nextLagosMidnight();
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

function serializeDevConversion(conversion: DevConversion) {
  return {
    ...conversion,
    createdAt: conversion.createdAt.toISOString(),
    updatedAt: conversion.updatedAt.toISOString()
  };
}

export function createDevConversion(userId: string, input: { fileName: string; sourceVideoUrl: string; durationSeconds: number }) {
  const user = users.get(userId);
  if (!user) return null;
  const now = new Date();
  const outputAudioUrl = input.sourceVideoUrl.replace("/videos/", "/audio/").replace(/\.[^.]+$/, ".ogg");
  const conversion: DevConversion = {
    id: `dev-conversion-${Date.now()}`,
    userId,
    fileName: input.fileName,
    sourceVideoUrl: input.sourceVideoUrl,
    outputAudioUrl,
    durationSeconds: input.durationSeconds,
    status: "completed",
    sendStatus: "sent",
    providerMessageId: `dev-message-${Date.now()}`,
    errorMessage: null,
    createdAt: now,
    updatedAt: now
  };
  conversions.set(conversion.id, conversion);
  user.dailyUsageCount += 1;
  return serializeDevConversion(conversion);
}

export function listDevConversions(userId: string) {
  return Array.from(conversions.values())
    .filter((conversion) => conversion.userId === userId)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 50)
    .map(serializeDevConversion);
}

export function getDevConversion(userId: string, id: string) {
  const conversion = conversions.get(id);
  if (!conversion || conversion.userId !== userId) return null;
  return serializeDevConversion(conversion);
}

export function deleteDevConversion(userId: string, id: string) {
  const conversion = conversions.get(id);
  if (!conversion || conversion.userId !== userId) return false;
  return conversions.delete(id);
}

export function createDevPayment(userId: string, input: { amount: number; currency: string; reference: string }) {
  const now = new Date();
  const payment: DevPayment = {
    id: `dev-payment-${Date.now()}`,
    userId,
    amount: input.amount,
    currency: input.currency,
    reference: input.reference,
    status: "initialized",
    provider: "kora",
    metadata: { plan: "premium_monthly" },
    createdAt: now,
    updatedAt: now
  };
  payments.set(payment.reference, payment);
  return payment;
}

export function activateDevPayment(reference: string, status: string) {
  const payment = payments.get(reference);
  if (!payment) return null;
  payment.status = status === "success" ? "success" : "failed";
  payment.updatedAt = new Date();

  if (payment.status === "success") {
    const user = users.get(payment.userId);
    if (user) {
      user.subscriptionTier = "premium";
      user.subscriptionStatus = "active";
    }
  }

  return payment;
}

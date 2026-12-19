import axios from "axios";
import bcrypt from "bcryptjs";
import { prisma } from "../config/prisma.js";
import { env, isDemoMode, isProduction } from "../config/env.js";
import { nextLagosMidnight } from "../utils/dates.js";
import { AppError } from "../utils/http.js";
import { completeDevWhatsAppActivationByMessage, findDevUser, setDevWhatsAppStatus } from "./devStore.js";

import { sendVoiceNoteMedia, sendWhatsAppStatusNotice } from "./whatsappClient.js";

export function formatWhatsAppActivationMessage(code: string) {
  return `Activation Code: <${code}>\n\n*Do not Edit this code! Press Send to register!*`;
}

function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits ? `+${digits}` : "";
}

function extractActivationCode(message: string) {
  const bracketed = message.match(/<([^>]+)>/);
  if (bracketed?.[1]) return bracketed[1].trim();
  const plain = message.match(/Activation Code:\s*([A-Za-z0-9_-]+)/i);
  if (plain?.[1]) return plain[1].trim();
  const anyCode = message.match(/([A-Za-z0-9_-]{15,30})/);
  return anyCode?.[1]?.trim() ?? null;
}

export async function completeWhatsAppUserActivation(senderPhone: string, message?: string) {
  const verifiedPhone = normalizePhone(senderPhone);
  if (!verifiedPhone) throw new AppError(422, "Invalid WhatsApp sender phone", "WHATSAPP_SENDER_INVALID");

  if (message) {
    completeDevWhatsAppActivationByMessage(verifiedPhone, message);
  }

  const code = message ? extractActivationCode(message) : null;

  let activation = null;
  if (code) {
    try {
      const candidates = await prisma.otpCode.findMany({
        where: {
          consumedAt: null,
          expiresAt: { gt: new Date() }
        },
        orderBy: { createdAt: "desc" },
        take: 100
      });

      for (const candidate of candidates) {
        if (await bcrypt.compare(code, candidate.codeHash)) {
          activation = candidate;
          break;
        }
      }
    } catch (dbErr) {
      console.warn("[AudioDrop] Database error during activation lookup:", dbErr);
    }
  }

  let targetPhone = verifiedPhone;
  if (activation?.phone && activation.phone !== "pending" && activation.phone.startsWith("+")) {
    targetPhone = normalizePhone(activation.phone);
  }

  let user = await prisma.user.upsert({
    where: { phone: targetPhone },
    update: {},
    create: {
      phone: targetPhone,
      usageResetAt: nextLagosMidnight()
    }
  });

  await prisma.$transaction([
    prisma.whatsAppAccount.upsert({
      where: { userId: user.id },
      update: {
        phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
        businessId: env.WHATSAPP_BUSINESS_PHONE_NUMBER,
        status: "connected",
        accessTokenEncrypted: env.WHATSAPP_ACCESS_TOKEN
      },
      create: {
        userId: user.id,
        phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
        businessId: env.WHATSAPP_BUSINESS_PHONE_NUMBER,
        status: "connected",
        accessTokenEncrypted: env.WHATSAPP_ACCESS_TOKEN
      }
    }),
    ...(activation ? [
      prisma.otpCode.update({
        where: { id: activation.id },
        data: { consumedAt: new Date(), userId: user.id }
      })
    ] : [])
  ]);

  console.log(`[AudioDrop] User record 100% synced in DB for verified phone: ${user.phone} (${user.id})`);
  return user;
}

export async function processWhatsAppWebhook(payload: unknown) {
  const entries = (payload as { entry?: Array<{ changes?: Array<{ value?: { messages?: Array<{ from?: string; type?: string; text?: { body?: string } }> } }> }> })?.entry ?? [];
  const results: Array<{ from: string; status: "verified" | "ignored" | "failed"; reason?: string }> = [];

  for (const entry of entries) {
    for (const change of entry.changes ?? []) {
      for (const message of change.value?.messages ?? []) {
        const body = message.text?.body;
        if (!message.from || message.type !== "text" || !body) {
          results.push({ from: message.from ?? "unknown", status: "ignored", reason: "non_text_message" });
          continue;
        }

        try {
          await completeWhatsAppUserActivation(message.from, body);
          results.push({ from: message.from, status: "verified" });
        } catch (error) {
          results.push({
            from: message.from,
            status: "failed",
            reason: error instanceof Error ? error.message : "Activation failed"
          });
        }
      }
    }
  }

  return results;
}

export async function startWhatsAppOnboarding(userId: string) {
  if (isProduction && (!env.META_APP_ID || !env.META_CONFIG_ID)) {
    throw new AppError(500, "Meta onboarding is not configured", "WHATSAPP_NOT_CONFIGURED");
  }

  try {
    await prisma.whatsAppAccount.upsert({
      where: { userId },
      update: { status: "pending" },
      create: { userId, status: "pending" }
    });
  } catch (error) {
    if (!isDemoMode) throw error;
    if (!setDevWhatsAppStatus(userId, "pending")) throw error;
  }

  const params = new URLSearchParams({
    client_id: env.META_APP_ID ?? "dev-meta-app",
    config_id: env.META_CONFIG_ID ?? "dev-config",
    response_type: "code",
    override_default_response_type: "true",
    redirect_uri: `${env.API_URL}/whatsapp/onboarding/complete`
  });

  return {
    onboardingUrl: isProduction && !isDemoMode
      ? `https://www.facebook.com/dialog/oauth?${params.toString()}`
      : `${env.API_URL}/whatsapp/dev-connect?userId=${userId}`
  };
}

export async function completeWhatsAppOnboarding(userId: string, payload: { wabaId?: string; phoneNumberId?: string; businessId?: string; code?: string }) {
  if (isProduction && (!payload.wabaId || !payload.phoneNumberId || !payload.businessId || !env.WHATSAPP_ACCESS_TOKEN)) {
    throw new AppError(422, "Complete WhatsApp onboarding requires production account identifiers", "WHATSAPP_ONBOARDING_INCOMPLETE");
  }

  const wabaId = payload.wabaId || "waba-audio-drop";
  const phoneNumberId = payload.phoneNumberId || env.WHATSAPP_PHONE_NUMBER_ID || "phone-audio-drop";
  const businessId = payload.businessId || "biz-audio-drop";
  const token = payload.code || env.WHATSAPP_ACCESS_TOKEN || "token-audio-drop";

  try {
    return await prisma.whatsAppAccount.upsert({
      where: { userId },
      update: {
        wabaId,
        phoneNumberId,
        businessId,
        status: "connected",
        accessTokenEncrypted: token
      },
      create: {
        userId,
        wabaId,
        phoneNumberId,
        businessId,
        status: "connected",
        accessTokenEncrypted: token
      }
    });
  } catch (error) {
    if (!isDemoMode) throw error;
    const account = setDevWhatsAppStatus(userId, "connected");
    if (account) return account;
    return {
      id: `wa-${userId}`,
      userId,
      wabaId,
      phoneNumberId,
      businessId,
      status: "connected" as const,
      accessTokenEncrypted: token,
      createdAt: new Date(),
      updatedAt: new Date()
    };
  }
}

export async function sendWhatsAppNotice(userId: string, text: string) {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    const targetPhone = user?.phone;
    if (targetPhone && !targetPhone.includes("262508417945631")) {
      await sendWhatsAppStatusNotice(targetPhone, text);
    }
  } catch (err) {
    console.warn(`[AudioDrop] Notice to user ${userId} skipped:`, err);
  }
}

export async function sendVoiceNote(userId: string, audioUrl: string, localFilePath?: string) {
  let targetPhone: string | null = null;
  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (user?.phone && !user.phone.includes("262508417945631")) {
      targetPhone = user.phone;
    }
  } catch (error) {
    if (isDemoMode) {
      const devUser = findDevUser(userId);
      if (devUser?.phone && !devUser.phone.includes("262508417945631")) {
        targetPhone = devUser.phone;
      }
    }
  }

  if (!targetPhone) {
    throw new AppError(404, "User account or verified phone number not found", "USER_PHONE_NOT_FOUND");
  }

  if (isDemoMode) {
    return { providerMessageId: `dev-message-${Date.now()}` };
  }

  console.log(`[AudioDrop] Delivering voice note audio to user WhatsApp number (${userId}): ${targetPhone}`);
  return await sendVoiceNoteMedia(targetPhone, localFilePath || audioUrl, audioUrl);
}

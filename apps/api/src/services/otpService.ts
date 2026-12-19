import axios from "axios";
import bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { prisma } from "../config/prisma.js";
import { env, isDemoMode } from "../config/env.js";
import { nextLagosMidnight } from "../utils/dates.js";
import { AppError } from "../utils/http.js";
import { completeDevWhatsAppActivation, createDevWhatsAppActivation, getDevWhatsAppActivationResult, saveDevOtp, serializeDevProfile, verifyDevOtp } from "./devStore.js";
import { issueTokens } from "./tokenService.js";
import { completeWhatsAppUserActivation, formatWhatsAppActivationMessage } from "./whatsappService.js";
import { getAdminPhoneNumber } from "./whatsappClient.js";

function generateOtp() {
  if (isDemoMode) return env.OTP_DEV_CODE;
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function deliverOtp(phone: string, code: string) {
  if (isDemoMode) return;
  if (!env.OTP_DELIVERY_WEBHOOK_URL) {
    throw new AppError(500, "OTP delivery is not configured", "OTP_DELIVERY_NOT_CONFIGURED");
  }

  await axios.post(env.OTP_DELIVERY_WEBHOOK_URL, {
    phone,
    code,
    message: `Your AudioDrop verification code is ${code}. It expires in 10 minutes.`
  }, { timeout: 10000 });
}

export async function requestOtp(phone: string) {
  const code = generateOtp();
  const codeHash = await bcrypt.hash(code, 10);

  try {
    await prisma.otpCode.create({
      data: {
        phone,
        codeHash,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000)
      }
    });
  } catch (error) {
    if (!isDemoMode) throw error;
    saveDevOtp(phone, code);
    console.warn("Using in-memory development OTP store because Prisma is unavailable.");
  }

  await deliverOtp(phone, code);

  if (isDemoMode) return { devCode: code };
  return {};
}

function normalizeBusinessPhone() {
  const pairedPhone = getAdminPhoneNumber();
  if (pairedPhone) return pairedPhone;
  const envPhone = env.WHATSAPP_BUSINESS_PHONE_NUMBER?.replace(/\D/g, "");
  return envPhone || "2348145252265";
}

function generateActivationCode() {
  return nanoid(20);
}

function buildWhatsAppUrl(message: string) {
  const businessPhone = normalizeBusinessPhone();
  return `https://wa.me/${businessPhone}?text=${encodeURIComponent(message)}`;
}

export async function requestWhatsAppActivation(phone?: string) {
  const code = generateActivationCode();
  const codeHash = await bcrypt.hash(code, 10);
  const message = formatWhatsAppActivationMessage(code);
  const targetPhone = phone && phone.trim().length > 0 ? phone.trim() : "pending";

  let user = null;
  if (targetPhone !== "pending") {
    try {
      user = await prisma.user.upsert({
        where: { phone: targetPhone },
        update: {},
        create: { phone: targetPhone, usageResetAt: nextLagosMidnight() }
      });
    } catch (err) {
      console.warn("[AudioDrop] Could not pre-create user for phone activation:", err);
    }
  }

  try {
    const activation = await prisma.otpCode.create({
      data: {
        phone: targetPhone,
        userId: user?.id,
        codeHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000)
      }
    });

    return {
      activationId: activation.id,
      code,
      message,
      whatsappUrl: buildWhatsAppUrl(message),
      expiresAt: activation.expiresAt.toISOString()
    };
  } catch (error) {
    const activation = createDevWhatsAppActivation(targetPhone, code);
    console.warn("[AudioDrop] Database unreachable or offline. Using fallback activation store.");
    return {
      activationId: activation.id,
      code,
      message,
      whatsappUrl: buildWhatsAppUrl(message),
      expiresAt: activation.expiresAt.toISOString()
    };
  }
}

export async function getWhatsAppActivationStatus(activationId: string) {
  let activation = null;
  try {
    activation = await prisma.otpCode.findUnique({ where: { id: activationId } });
  } catch (error) {
    // Database query failed, check dev store fallback below
  }

  if (!activation) {
    const result = getDevWhatsAppActivationResult(activationId);
    if (result.status === "pending") return { status: "pending" as const };
    if (result.status === "verified" && result.user) {
      return {
        status: "verified" as const,
        user: serializeDevProfile(result.user),
        tokens: issueTokens({ sub: result.user.id, phone: result.user.phone })
      };
    }
    throw new AppError(410, "Activation code has expired", "ACTIVATION_EXPIRED");
  }

  if (activation.expiresAt <= new Date()) {
    throw new AppError(410, "Activation code has expired", "ACTIVATION_EXPIRED");
  }

  if (!activation.consumedAt || !activation.userId) {
    return { status: "pending" as const };
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: activation.userId },
    include: { whatsappAccount: true }
  });

  return {
    status: "verified" as const,
    user: {
      id: user.id,
      phone: user.phone,
      displayName: user.displayName,
      subscriptionTier: user.subscriptionTier,
      subscriptionStatus: user.subscriptionStatus,
      whatsappStatus: user.whatsappAccount?.status ?? "not_connected"
    },
    tokens: issueTokens({ sub: user.id, phone: user.phone })
  };
}

export async function completeDemoWhatsAppActivation(activationId: string) {
  if (!isDemoMode) throw new AppError(404, "Not found", "NOT_FOUND");
  const user = completeDevWhatsAppActivation(activationId);
  if (!user) throw new AppError(410, "Activation code has expired", "ACTIVATION_EXPIRED");
  await completeWhatsAppUserActivation(user.phone).catch(() => undefined);
  return {
    status: "verified" as const,
    user: serializeDevProfile(user),
    tokens: issueTokens({ sub: user.id, phone: user.phone })
  };
}

export async function verifyOtp(phone: string, code: string) {
  let otp;
  try {
    otp = await prisma.otpCode.findFirst({
      where: {
        phone,
        consumedAt: null,
        expiresAt: { gt: new Date() }
      },
      orderBy: { createdAt: "desc" }
    });
  } catch (error) {
    if (!isDemoMode) throw error;
    const result = verifyDevOtp(phone, code);
    if (!result.ok && result.reason === "locked") throw new AppError(429, "Too many verification attempts", "OTP_LOCKED");
    if (!result.ok && result.reason === "invalid") throw new AppError(401, "Invalid verification code", "OTP_INVALID");
    if (!result.ok) throw new AppError(401, "Code has expired or was not requested", "OTP_EXPIRED");

    return {
      user: result.user,
      tokens: issueTokens({ sub: result.user.id, phone: result.user.phone })
    };
  }

  if (!otp) throw new AppError(401, "Code has expired or was not requested", "OTP_EXPIRED");
  if (otp.attemptCount >= 5) throw new AppError(429, "Too many verification attempts", "OTP_LOCKED");

  const valid = await bcrypt.compare(code, otp.codeHash);
  if (!valid) {
    await prisma.otpCode.update({ where: { id: otp.id }, data: { attemptCount: { increment: 1 } } });
    throw new AppError(401, "Invalid verification code", "OTP_INVALID");
  }

  const user = await prisma.user.upsert({
    where: { phone },
    update: {},
    create: {
      phone,
      usageResetAt: nextLagosMidnight()
    }
  });

  await prisma.otpCode.update({
    where: { id: otp.id },
    data: { consumedAt: new Date(), userId: user.id }
  });

  return {
    user,
    tokens: issueTokens({ sub: user.id, phone: user.phone })
  };
}

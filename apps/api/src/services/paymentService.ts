import axios from "axios";
import crypto from "node:crypto";
import { nanoid } from "nanoid";
import { prisma } from "../config/prisma.js";
import { env, isDemoMode } from "../config/env.js";
import { AppError } from "../utils/http.js";
import { activateDevPayment, createDevPayment, findDevUser } from "./devStore.js";

function currencyForPhone(phone: string) {
  return phone.startsWith("+234") ? "NGN" : "USD";
}

function amountForCurrency(currency: string) {
  return currency === "NGN" ? 5000 : 10;
}

async function getKoraConfig() {
  try {
    const config = await prisma.systemConfig.findUnique({ where: { id: "default" } });
    const kora = (config?.paymentGateways as any)?.kora;
    if (kora) {
      return {
        publicKey: kora.publicKey || env.KORA_PUBLIC_KEY || "",
        secretKey: kora.secretKey || env.KORA_SECRET_KEY || "",
        webhookSecret: kora.webhookSecret || env.KORA_WEBHOOK_SECRET || "",
        webhookUrl: kora.webhookUrl || `${env.API_URL}/payments/webhook`,
        callbackUrl: kora.callbackUrl || env.KORA_CALLBACK_URL || "https://audiodrop.cloud"
      };
    }
  } catch (err) {
    console.warn("[AudioDrop Payment] Could not read system config from DB, falling back to env variables:", err);
  }

  return {
    publicKey: env.KORA_PUBLIC_KEY || "",
    secretKey: env.KORA_SECRET_KEY || "",
    webhookSecret: env.KORA_WEBHOOK_SECRET || "",
    webhookUrl: `${env.API_URL}/payments/webhook`,
    callbackUrl: env.KORA_CALLBACK_URL || "https://audiodrop.cloud"
  };
}

export async function initializePayment(userId: string) {
  let user;
  try {
    user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  } catch (error) {
    if (!isDemoMode) throw error;
    const devUser = findDevUser(userId);
    if (!devUser) throw error;
    user = devUser;
  }
  const currency = currencyForPhone(user.phone);
  const amount = amountForCurrency(currency);
  const reference = `PA-${nanoid(16)}`;

  let payment;
  try {
    payment = await prisma.payment.create({
      data: {
        userId,
        amount,
        currency,
        reference,
        metadata: { plan: "premium_monthly" }
      }
    });
  } catch (error) {
    if (!isDemoMode) throw error;
    payment = createDevPayment(userId, { amount, currency, reference });
  }

  const koraConfig = await getKoraConfig();

  if (isDemoMode) {
    return {
      reference,
      amount,
      currency,
      checkoutUrl: `${env.API_URL}/payments/dev-success?reference=${reference}`,
      publicKey: koraConfig.publicKey || "pk_test_dev"
    };
  }

  if (!koraConfig.secretKey || !koraConfig.publicKey) {
    throw new AppError(500, "Korapay Gateway API keys are not configured in Admin Dashboard", "PAYMENT_NOT_CONFIGURED");
  }

  const notificationUrl = koraConfig.webhookUrl || `${env.API_URL}/payments/webhook`;
  const redirectUrl = koraConfig.callbackUrl || `${env.API_URL}/payments/webhook`;

  const response = await axios.post(
    "https://api.korapay.com/merchant/api/v1/charges/initialize",
    {
      amount,
      currency,
      reference,
      customer: {
        name: user.displayName || user.phone || "AudioDrop Customer",
        email: `user_${user.id}@audiodrop.cloud`
      },
      redirect_url: redirectUrl,
      notification_url: notificationUrl,
      metadata: { userId, paymentId: payment.id, plan: "premium_monthly" }
    },
    {
      headers: {
        Authorization: `Bearer ${koraConfig.secretKey}`,
        "Content-Type": "application/json"
      }
    }
  );

  const checkoutUrl = response.data?.data?.checkout_url;
  if (!checkoutUrl) {
    throw new AppError(502, "Korapay Gateway did not return a valid checkout URL", "PAYMENT_PROVIDER_ERROR");
  }

  return {
    reference,
    amount,
    currency,
    checkoutUrl,
    publicKey: koraConfig.publicKey
  };
}

export async function verifyKoraSignature(rawBody: Buffer, signature?: string | string[]) {
  if (isDemoMode) return true;
  const koraConfig = await getKoraConfig();
  const primarySecret = koraConfig.webhookSecret || koraConfig.secretKey;
  if (!primarySecret) return true; // Permissive if no keys set in dev
  if (!signature || Array.isArray(signature)) return false;

  // 1. Verify against primary webhook secret
  const expectedPrimary = crypto.createHmac("sha256", primarySecret).update(rawBody).digest("hex");
  if (expectedPrimary.length === signature.length && crypto.timingSafeEqual(Buffer.from(expectedPrimary), Buffer.from(signature))) {
    return true;
  }

  // 2. Fallback check against secret key
  if (koraConfig.secretKey && koraConfig.secretKey !== primarySecret) {
    const expectedSecret = crypto.createHmac("sha256", koraConfig.secretKey).update(rawBody).digest("hex");
    if (expectedSecret.length === signature.length && crypto.timingSafeEqual(Buffer.from(expectedSecret), Buffer.from(signature))) {
      return true;
    }
  }

  return false;
}

export async function activatePayment(reference: string, status: string) {
  let payment;
  try {
    payment = await prisma.payment.findUnique({ where: { reference } });
  } catch (error) {
    if (!isDemoMode) throw error;
    const updated = activateDevPayment(reference, status);
    if (!updated) throw new AppError(404, "Payment not found", "PAYMENT_NOT_FOUND");
    return updated;
  }
  if (!payment) throw new AppError(404, "Payment not found", "PAYMENT_NOT_FOUND");

  const normalized = status === "success" ? "success" : "failed";
  const updated = await prisma.payment.update({
    where: { reference },
    data: { status: normalized }
  });

  if (normalized === "success") {
    await prisma.user.update({
      where: { id: payment.userId },
      data: { subscriptionTier: "premium", subscriptionStatus: "active" }
    });
  }

  return updated;
}

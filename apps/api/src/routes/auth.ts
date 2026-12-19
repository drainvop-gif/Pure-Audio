import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { completeDemoWhatsAppActivation, getWhatsAppActivationStatus, requestOtp, requestWhatsAppActivation, verifyOtp } from "../services/otpService.js";
import { issueTokens, verifyRefreshToken } from "../services/tokenService.js";
import { sendError } from "../utils/http.js";

export const authRouter = Router();

export function sanitizePhone(input?: unknown): string | undefined {
  if (!input || typeof input !== "string") return undefined;
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("23814")) {
    digits = "234" + digits.slice(3);
  }
  if (digits.length < 8) return undefined;
  return `+${digits}`;
}

const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false
});

authRouter.post("/request-otp", otpLimiter, async (req, res) => {
  try {
    const rawPhone = typeof req.body?.phone === "string" ? req.body.phone : undefined;
    const phone = sanitizePhone(rawPhone);
    if (!phone) {
      return res.status(400).json({ error: { message: "Invalid phone number format", code: "INVALID_PHONE" } });
    }
    const result = await requestOtp(phone);
    res.json({ message: "Verification code sent", ...result });
  } catch (error) {
    sendError(res, error);
  }
});

authRouter.post("/whatsapp-activation/start", otpLimiter, async (req, res) => {
  try {
    const rawPhone = typeof req.body?.phone === "string" ? req.body.phone : undefined;
    const phone = sanitizePhone(rawPhone);
    const result = await requestWhatsAppActivation(phone);
    res.json(result);
  } catch (error) {
    sendError(res, error);
  }
});

authRouter.get("/whatsapp-activation/:activationId", async (req, res) => {
  try {
    const { activationId } = z.object({ activationId: z.string().min(1) }).parse(req.params);
    res.json(await getWhatsAppActivationStatus(activationId));
  } catch (error) {
    sendError(res, error);
  }
});

authRouter.post("/whatsapp-activation/:activationId/dev-complete", async (req, res) => {
  try {
    const { activationId } = z.object({ activationId: z.string().min(1) }).parse(req.params);
    res.json(await completeDemoWhatsAppActivation(activationId));
  } catch (error) {
    sendError(res, error);
  }
});

authRouter.post("/verify-otp", async (req, res) => {
  try {
    const rawPhone = typeof req.body?.phone === "string" ? req.body.phone : undefined;
    const phone = sanitizePhone(rawPhone);
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!phone) {
      return res.status(400).json({ error: { message: "Invalid phone number format", code: "INVALID_PHONE" } });
    }
    if (!code || code.length !== 6) {
      return res.status(400).json({ error: { message: "Verification code must be 6 digits", code: "INVALID_CODE" } });
    }
    const result = await verifyOtp(phone, code);
    res.json({
      tokens: result.tokens,
      user: {
        id: result.user.id,
        phone: result.user.phone,
        displayName: result.user.displayName,
        subscriptionTier: result.user.subscriptionTier,
        subscriptionStatus: result.user.subscriptionStatus
      }
    });
  } catch (error) {
    sendError(res, error);
  }
});

authRouter.post("/refresh", async (req, res) => {
  try {
    const { refreshToken } = z.object({ refreshToken: z.string().min(1) }).parse(req.body);
    const payload = verifyRefreshToken(refreshToken);
    res.json({ tokens: issueTokens({ sub: payload.sub, phone: payload.phone }) });
  } catch (error) {
    sendError(res, error);
  }
});

import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { getUsage, serializeProfile } from "../services/userService.js";
import { sendError } from "../utils/http.js";

export const userRouter = Router();

import { z } from "zod";
import { issueTokens } from "../services/tokenService.js";
import { prisma } from "../config/prisma.js";
import { isDemoMode } from "../config/env.js";
import { upsertDevUser } from "../services/devStore.js";

userRouter.get("/me", requireAuth, async (req, res) => {
  try {
    res.json({ user: await serializeProfile(req.user!.id) });
  } catch (error) {
    sendError(res, error);
  }
});

userRouter.post("/me/phone", requireAuth, async (req, res) => {
  try {
    const input = z.object({ phone: z.string().min(8) }).parse(req.body);
    const cleanPhone = input.phone.startsWith("+") ? input.phone : `+${input.phone.replace(/\D/g, "")}`;

    let updatedUser;
    try {
      updatedUser = await prisma.user.update({
        where: { id: req.user!.id },
        data: { phone: cleanPhone }
      });
    } catch (err) {
      if (isDemoMode) {
        const devUser = upsertDevUser(cleanPhone);
        updatedUser = { ...devUser, phone: cleanPhone };
      } else {
        throw err;
      }
    }

    const tokens = issueTokens({ sub: req.user!.id, phone: cleanPhone });
    res.json({
      user: await serializeProfile(req.user!.id),
      tokens
    });
  } catch (error) {
    sendError(res, error);
  }
});

userRouter.get("/usage", requireAuth, async (req, res) => {
  try {
    res.json({ usage: await getUsage(req.user!.id) });
  } catch (error) {
    sendError(res, error);
  }
});

userRouter.get("/subscription", requireAuth, async (req, res) => {
  try {
    const profile = await serializeProfile(req.user!.id);
    res.json({
      subscription: {
        tier: profile.subscriptionTier,
        status: profile.subscriptionStatus,
        plans: [
          { id: "free", name: "Free", price: 0, currency: "NGN", limits: "5 videos/day, 5 minutes max" },
          { id: "premium", name: "Premium", price: 50000, currency: "NGN", limits: "Unlimited conversions" },
          { id: "premium-usd", name: "Premium", price: 100, currency: "USD", limits: "Unlimited conversions" }
        ]
      }
    });
  } catch (error) {
    sendError(res, error);
  }
});

userRouter.post("/subscription/cancel", requireAuth, async (_req, res) => {
  res.status(202).json({ message: "Cancellation request received" });
});

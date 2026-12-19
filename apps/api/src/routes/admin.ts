import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { issueTokens } from "../services/tokenService.js";
import { getWhatsAppStatus } from "../services/whatsappClient.js";
import { env } from "../config/env.js";
import { AppError, sendError } from "../utils/http.js";

export const adminRouter = Router();

// Middleware: Require Admin Role
async function requireAdmin(req: any, res: any, next: any) {
  try {
    if (!req.user?.id) throw new AppError(401, "Authentication required", "AUTH_REQUIRED");
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user || user.role !== "admin") {
      throw new AppError(403, "Admin access required", "ADMIN_ACCESS_REQUIRED");
    }
    next();
  } catch (err) {
    sendError(res, err);
  }
}

// 1. Admin Login
adminRouter.post("/auth/login", async (req, res) => {
  try {
    const { email, password } = z.object({
      email: z.string().email(),
      password: z.string().min(6)
    }).parse(req.body);

    const cleanEmail = email.trim().toLowerCase();
    let user = await prisma.user.findUnique({ where: { email: cleanEmail } });

    if (!user && cleanEmail === "hikefrm@gmail.com") {
      const passwordHash = await bcrypt.hash("AudioDropAdmin2026!", 10);
      user = await prisma.user.upsert({
        where: { email: cleanEmail },
        update: { role: "admin", passwordHash },
        create: {
          email: cleanEmail,
          phone: "+2348145252265",
          displayName: "Admin",
          role: "admin",
          passwordHash,
          usageResetAt: new Date()
        }
      });
    }

    if (!user || user.role !== "admin" || !user.passwordHash) {
      throw new AppError(401, "Invalid admin credentials", "ADMIN_AUTH_FAILED");
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, "Invalid admin credentials", "ADMIN_AUTH_FAILED");
    }

    const tokens = issueTokens({ sub: user.id, phone: user.phone });
    res.json({
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        role: user.role
      },
      tokens
    });
  } catch (error) {
    sendError(res, error);
  }
});

// 2. Admin Forgot Password Request
adminRouter.post("/auth/forgot-password", async (req, res) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const cleanEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });

    if (!user || user.role !== "admin") {
      return res.json({ message: "If this admin email exists, a password reset code has been issued." });
    }

    const resetCode = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await bcrypt.hash(resetCode, 10);

    await prisma.otpCode.create({
      data: {
        phone: user.phone,
        userId: user.id,
        codeHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000)
      }
    });

    console.log(`[AudioDrop Admin] Password reset code generated for ${cleanEmail}: ${resetCode}`);
    res.json({ message: "Password reset code sent", devResetCode: resetCode });
  } catch (error) {
    sendError(res, error);
  }
});

// 3. Admin Reset Password
adminRouter.post("/auth/reset-password", async (req, res) => {
  try {
    const { email, code, newPassword } = z.object({
      email: z.string().email(),
      code: z.string().length(6),
      newPassword: z.string().min(6)
    }).parse(req.body);

    const cleanEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!user || user.role !== "admin") {
      throw new AppError(404, "Admin user not found", "NOT_FOUND");
    }

    const otp = await prisma.otpCode.findFirst({
      where: {
        userId: user.id,
        consumedAt: null,
        expiresAt: { gt: new Date() }
      },
      orderBy: { createdAt: "desc" }
    });

    if (!otp) throw new AppError(401, "Reset code expired or not found", "CODE_EXPIRED");

    const valid = await bcrypt.compare(code, otp.codeHash);
    if (!valid) throw new AppError(401, "Invalid reset code", "CODE_INVALID");

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash }
      }),
      prisma.otpCode.update({
        where: { id: otp.id },
        data: { consumedAt: new Date() }
      })
    ]);

    res.json({ message: "Admin password reset successfully. Please log in with your new password." });
  } catch (error) {
    sendError(res, error);
  }
});

// Helper to serialize BigInt fields in SystemConfig
function serializeConfig(config: any) {
  if (!config) return null;
  return {
    ...config,
    freeMaxFileSizeBytes: Number(config.freeMaxFileSizeBytes ?? 104857600),
    proMaxFileSizeBytes: Number(config.proMaxFileSizeBytes ?? 524288000)
  };
}

// 4. Get System Configuration & Gateway Keys
adminRouter.get("/config", requireAuth, requireAdmin, async (_req, res) => {
  try {
    let config = await prisma.systemConfig.findUnique({ where: { id: "default" } });
    if (!config) {
      config = await prisma.systemConfig.create({
        data: {
          id: "default",
          freeDailyLimit: 5,
          freeMaxDurationSeconds: 300,
          freeMaxFileSizeBytes: BigInt(104857600),
          proMaxDurationSeconds: 7200,
          proMaxFileSizeBytes: BigInt(524288000),
          paymentGateways: {
            kora: {
              publicKey: env.KORA_PUBLIC_KEY ?? "",
              secretKey: env.KORA_SECRET_KEY ?? "",
              webhookSecret: env.KORA_WEBHOOK_SECRET ?? "",
              webhookUrl: `${env.API_URL}/payments/webhook`,
              callbackUrl: env.KORA_CALLBACK_URL ?? "pureaudio://payments/callback"
            }
          }
        }
      });
    }
    res.json({ config: serializeConfig(config) });
  } catch (error) {
    sendError(res, error);
  }
});

// 5. Update System Configuration & Gateway Keys
adminRouter.put("/config", requireAuth, requireAdmin, async (req, res) => {
  try {
    const input = z.object({
      freeDailyLimit: z.number().int().min(1).optional(),
      freeMaxDurationSeconds: z.number().int().min(30).optional(),
      freeMaxFileSizeBytes: z.number().int().min(1048576).optional(),
      proMaxDurationSeconds: z.number().int().min(60).optional(),
      proMaxFileSizeBytes: z.number().int().min(1048576).optional(),
      paymentGateways: z.object({
        kora: z.object({
          publicKey: z.string().optional(),
          secretKey: z.string().optional(),
          webhookSecret: z.string().optional(),
          webhookUrl: z.string().optional(),
          callbackUrl: z.string().optional()
        }).optional(),
        paystack: z.object({ publicKey: z.string().optional(), secretKey: z.string().optional() }).optional(),
        flutterwave: z.object({ publicKey: z.string().optional(), secretKey: z.string().optional() }).optional(),
        stripe: z.object({ publicKey: z.string().optional(), secretKey: z.string().optional() }).optional()
      }).optional()
    }).parse(req.body);

    const updateData: any = {};
    if (input.freeDailyLimit !== undefined) updateData.freeDailyLimit = input.freeDailyLimit;
    if (input.freeMaxDurationSeconds !== undefined) updateData.freeMaxDurationSeconds = input.freeMaxDurationSeconds;
    if (input.freeMaxFileSizeBytes !== undefined) updateData.freeMaxFileSizeBytes = BigInt(input.freeMaxFileSizeBytes);
    if (input.proMaxDurationSeconds !== undefined) updateData.proMaxDurationSeconds = input.proMaxDurationSeconds;
    if (input.proMaxFileSizeBytes !== undefined) updateData.proMaxFileSizeBytes = BigInt(input.proMaxFileSizeBytes);
    if (input.paymentGateways !== undefined) updateData.paymentGateways = input.paymentGateways;

    const config = await prisma.systemConfig.upsert({
      where: { id: "default" },
      update: updateData,
      create: {
        id: "default",
        freeDailyLimit: input.freeDailyLimit ?? 5,
        freeMaxDurationSeconds: input.freeMaxDurationSeconds ?? 300,
        freeMaxFileSizeBytes: BigInt(input.freeMaxFileSizeBytes ?? 104857600),
        proMaxDurationSeconds: input.proMaxDurationSeconds ?? 7200,
        proMaxFileSizeBytes: BigInt(input.proMaxFileSizeBytes ?? 524288000),
        paymentGateways: input.paymentGateways ?? {}
      }
    });

    res.json({ message: "System configuration updated successfully", config: serializeConfig(config) });
  } catch (error) {
    sendError(res, error);
  }
});

// 6. Get Transaction Ledger
adminRouter.get("/transactions", requireAuth, requireAdmin, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10));
    const limit = Math.max(1, Math.min(100, parseInt(String(req.query.limit || "20"), 10)));
    const skip = (page - 1) * limit;

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          user: {
            select: { id: true, phone: true, email: true, subscriptionTier: true }
          }
        }
      }),
      prisma.payment.count()
    ]);

    res.json({
      transactions: payments,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    sendError(res, error);
  }
});

// 7. Get System Dashboard Stats
adminRouter.get("/stats", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [totalUsers, totalConversions, totalPayments, whatsappStatus] = await Promise.all([
      prisma.user.count(),
      prisma.conversion.count(),
      prisma.payment.aggregate({
        where: { status: "success" },
        _sum: { amount: true },
        _count: true
      }),
      Promise.resolve(getWhatsAppStatus())
    ]);

    res.json({
      stats: {
        totalUsers,
        totalConversions,
        totalRevenueNGN: (totalPayments._sum.amount ?? 0) / 100,
        successfulPaymentsCount: totalPayments._count,
        whatsapp: whatsappStatus
      }
    });
  } catch (error) {
    sendError(res, error);
  }
});

// 8. Storage Status / Purge (Cleanup Disabled - All Files Permanently Retained)
adminRouter.post("/storage/purge", requireAuth, requireAdmin, async (_req, res) => {
  res.json({
    message: "Permanent storage active. Automatic and manual cleanup are 100% disabled.",
    videoCount: 0,
    audioCount: 0
  });
});

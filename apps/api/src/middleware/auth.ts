import type { NextFunction, Request, Response } from "express";
import { prisma } from "../config/prisma.js";
import { isDemoMode } from "../config/env.js";
import { AppError, sendError } from "../utils/http.js";
import { findDevUser } from "../services/devStore.js";
import { verifyAccessToken } from "../services/tokenService.js";
import { nextLagosMidnight } from "../utils/dates.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        phone: string;
      };
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) throw new AppError(401, "Missing authorization token", "AUTH_REQUIRED");

    const payload = verifyAccessToken(token);
    let user = null;
    try {
      user = await prisma.user.findUnique({ where: { id: payload.sub } });
    } catch (error) {
      if (isDemoMode) {
        const devUser = findDevUser(payload.sub);
        if (devUser) {
          user = { id: devUser.id, phone: devUser.phone };
        }
      }
    }

    if (!user && payload.phone && payload.phone.startsWith("+") && !payload.phone.includes("262508417945631")) {
      user = await prisma.user.upsert({
        where: { phone: payload.phone },
        update: {},
        create: { phone: payload.phone, usageResetAt: nextLagosMidnight() }
      });
    }

    if (!user) {
      throw new AppError(401, "User session expired or invalid. Please log in again.", "AUTH_INVALID");
    }

    req.user = { id: user.id, phone: user.phone };
    next();
  } catch (error) {
    sendError(res, error);
  }
}

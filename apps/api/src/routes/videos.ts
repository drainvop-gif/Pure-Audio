import { Router } from "express";
import multer from "multer";
import path from "node:path";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getPublicApiUrl, isDemoMode } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { deleteDevConversion, getDevConversion, listDevConversions } from "../services/devStore.js";
import { createConversion, createUploadUrl, resendConversionVoiceNote } from "../services/conversionService.js";
import { AppError, sendError } from "../utils/http.js";

import { existsSync, mkdirSync } from "node:fs";
import { stat } from "node:fs/promises";

export const videosRouter = Router();

const uploadsVideoDir = path.join(process.cwd(), "uploads", "videos");
if (!existsSync(uploadsVideoDir)) {
  mkdirSync(uploadsVideoDir, { recursive: true });
}

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!existsSync(uploadsVideoDir)) {
      mkdirSync(uploadsVideoDir, { recursive: true });
    }
    cb(null, uploadsVideoDir);
  },
  filename: (_req, file, cb) => {
    let ext = path.extname(file.originalname || "").toLowerCase();
    if (!ext) {
      if (file.mimetype.includes("quicktime")) ext = ".mov";
      else if (file.mimetype.includes("webm")) ext = ".webm";
      else if (file.mimetype.includes("3gp")) ext = ".3gp";
      else if (file.mimetype.includes("m4v")) ext = ".m4v";
      else ext = ".mp4";
    }
    cb(null, `${nanoid()}${ext}`);
  }
});

const uploadMiddleware = multer({
  storage: uploadStorage,
  limits: { fileSize: 250 * 1024 * 1024 }
});

videosRouter.post("/videos/upload", requireAuth, (req, res, next) => {
  uploadMiddleware.single("video")(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        return sendError(res, new AppError(400, `Video upload error: ${err.message}`, "MULTER_ERROR"));
      }
      return sendError(res, err);
    }
    next();
  });
}, async (req, res) => {
  try {
    if (!req.file || !existsSync(req.file.path)) {
      throw new AppError(400, "No video file uploaded or file stream missing on server disk", "NO_FILE_UPLOADED");
    }
    const uploadedStat = await stat(req.file.path);
    if (uploadedStat.size === 0) {
      throw new AppError(400, "Uploaded file is empty (0 bytes received)", "EMPTY_FILE_UPLOADED");
    }
    const fileUrl = `${getPublicApiUrl()}/uploads/videos/${req.file.filename}`;
    console.log(`[AudioDrop Server Uploader] Internal mobile file upload complete (100% received, ${uploadedStat.size} bytes): ${req.file.filename}`);
    res.json({
      uploadUrl: fileUrl,
      fileUrl,
      fileName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: uploadedStat.size
    });
  } catch (error) {
    sendError(res, error);
  }
});

videosRouter.post("/videos/upload-url", requireAuth, async (req, res) => {
  try {
    const input = z.object({
      fileName: z.string().min(1),
      contentType: z.string().min(1)
    }).parse(req.body);
    res.json(await createUploadUrl(req.user!.id, input.fileName, input.contentType));
  } catch (error) {
    sendError(res, error);
  }
});

videosRouter.post("/videos/convert", requireAuth, async (req, res) => {
  try {
    const input = z.object({
      fileName: z.string().min(1),
      sourceVideoUrl: z.string().url(),
      durationSeconds: z.number().int().positive()
    }).parse(req.body);
    const conversion = await createConversion(req.user!.id, input);
    res.status(201).json({ conversion });
  } catch (error) {
    sendError(res, error);
  }
});

videosRouter.get("/conversions", requireAuth, async (req, res) => {
  try {
    let conversions;
    try {
      conversions = await prisma.conversion.findMany({
        where: { userId: req.user!.id },
        orderBy: { createdAt: "desc" },
        take: 50
      });
    } catch (error) {
      if (!isDemoMode) throw error;
      conversions = listDevConversions(req.user!.id);
    }
    res.json({ conversions });
  } catch (error) {
    sendError(res, error);
  }
});

videosRouter.get("/conversions/:id", requireAuth, async (req, res) => {
  try {
    let conversion;
    try {
      conversion = await prisma.conversion.findFirstOrThrow({
        where: { id: req.params.id, userId: req.user!.id }
      });
    } catch (error) {
      if (!isDemoMode) throw error;
      conversion = getDevConversion(req.user!.id, req.params.id);
      if (!conversion) throw new AppError(404, "Conversion not found", "CONVERSION_NOT_FOUND");
    }
    res.json({ conversion });
  } catch (error) {
    sendError(res, error);
  }
});

videosRouter.post("/conversions/:id/resend", requireAuth, async (req, res) => {
  try {
    const conversion = await resendConversionVoiceNote(req.user!.id, req.params.id);
    res.json({ conversion, message: "Voice note resent successfully to WhatsApp." });
  } catch (error) {
    sendError(res, error);
  }
});

videosRouter.delete("/conversions/:id", requireAuth, async (req, res) => {
  try {
    try {
      await prisma.conversion.deleteMany({
        where: { id: req.params.id, userId: req.user!.id }
      });
    } catch (error) {
      if (!isDemoMode) throw error;
      deleteDevConversion(req.user!.id, req.params.id);
    }
    res.status(204).send();
  } catch (error) {
    sendError(res, error);
  }
});

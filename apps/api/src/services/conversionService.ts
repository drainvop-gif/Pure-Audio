import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { nanoid } from "nanoid";
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { copyFile, mkdir, rm, stat } from "node:fs/promises";
import axios from "axios";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { prisma } from "../config/prisma.js";
import { env, getPublicApiUrl, isDemoMode, isProduction } from "../config/env.js";
import { FREE_DAILY_LIMIT, FREE_MAX_DURATION_SECONDS } from "../utils/dates.js";
import { AppError } from "../utils/http.js";
import { createDevConversion, findDevUser, getDevConversion, getDevUsage } from "./devStore.js";
import { resetUsageIfNeeded } from "./userService.js";
import { sendVoiceNote, sendWhatsAppNotice } from "./whatsappService.js";
import { enqueueConversion } from "./queueService.js";

const s3Client = env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
  ? new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: Boolean(env.S3_ENDPOINT),
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY
    }
  })
  : null;

function sanitizeFileName(fileName: string) {
  return path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
}

function publicStorageUrl(key: string) {
  if (!env.S3_PUBLIC_BASE_URL) {
    throw new AppError(500, "S3_PUBLIC_BASE_URL is required for production storage", "STORAGE_NOT_CONFIGURED");
  }
  return `${env.S3_PUBLIC_BASE_URL.replace(/\/$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

function ensureProductionStorage() {
  if (!s3Client) {
    throw new AppError(500, "Object storage is not configured", "STORAGE_NOT_CONFIGURED");
  }
  return s3Client;
}

async function runFfmpeg(inputPath: string, outputPath: string) {
  const executeFfmpeg = (args: string[]) =>
    new Promise<void>((resolve, reject) => {
      const child = spawn(env.FFMPEG_PATH, args);
      let stderr = "";
      child.stderr.on("data", (chunk) => {
        stderr += String(chunk);
      });
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) return resolve();
        reject(new Error(stderr.trim() || `ffmpeg exited with code ${code}`));
      });
    });

  console.log(`[AudioDrop FFmpeg Transcoder] Starting real Opus conversion: ${inputPath} -> ${outputPath}`);

  try {
    // Primary universal audio extraction & transcode matching exact WhatsApp Opus reference (48kHz mono 24k VoIP mode)
    await executeFfmpeg([
      "-y",
      "-analyzeduration", "100000000",
      "-probesize", "100000000",
      "-i", inputPath,
      "-vn",
      "-map", "0:a:0?",
      "-c:a", "libopus",
      "-b:a", "24k",
      "-ar", "48000",
      "-ac", "1",
      "-application", "voip",
      "-page_duration", "20000",
      "-f", "ogg",
      outputPath
    ]);
  } catch (primaryErr) {
    console.warn("[AudioDrop FFmpeg Transcoder] Primary libopus transcode notice:", primaryErr);
    try {
      // Fallback 1: Direct input re-encode without stream mapping requirement
      await executeFfmpeg([
        "-y",
        "-i", inputPath,
        "-vn",
        "-c:a", "libopus",
        "-b:a", "24k",
        "-ar", "48000",
        "-ac", "1",
        "-application", "voip",
        "-page_duration", "20000",
        "-f", "ogg",
        outputPath
      ]);
    } catch (fallbackErr) {
      console.error("[AudioDrop FFmpeg Transcoder] Audio conversion failed for file:", inputPath, fallbackErr);
      throw new AppError(422, "Unable to extract audio track from media file. Please ensure the file contains valid audio.", "AUDIO_EXTRACTION_FAILED");
    }
  }
}

function generateWhatsAppAudioFileName() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const year = now.getFullYear();
  const month = pad(now.getMonth() + 1);
  const day = pad(now.getDate());
  const hours = pad(now.getHours());
  const minutes = pad(now.getMinutes());
  const seconds = pad(now.getSeconds());
  const seq = String(Math.floor(10000000 + Math.random() * 90000000));
  return `${seq}-AUDIO-${year}-${month}-${day}-${hours}-${minutes}-${seconds}.opus`;
}

async function transcodeVideoToVoiceNote(sourceVideoUrl: string, conversionId: string) {
  const outputAudioFileName = generateWhatsAppAudioFileName();
  const uploadsAudioDir = path.join(process.cwd(), "uploads", "audio");
  await mkdir(uploadsAudioDir, { recursive: true });
  const finalLocalAudioPath = path.join(uploadsAudioDir, outputAudioFileName);

  const rawExt = path.extname(sourceVideoUrl.split("?")[0]) || ".mp4";
  const ext = rawExt.startsWith(".") ? rawExt : `.${rawExt}`;
  const workDir = path.join(tmpdir(), `audio-drop-${conversionId}`);
  const inputPath = path.join(workDir, `input-media${ext}`);
  const outputPath = path.join(workDir, "voice-note.opus");

  await mkdir(workDir, { recursive: true });
  try {
    let resolvedInput = inputPath;
    if (sourceVideoUrl.includes("/uploads/videos/")) {
      const fileName = path.basename(sourceVideoUrl.split("?")[0]);
      const candidatePaths = [
        path.join(process.cwd(), "uploads", "videos", fileName),
        path.join(process.cwd(), "apps", "api", "uploads", "videos", fileName),
        path.join(process.cwd(), "..", "..", "uploads", "videos", fileName),
        path.join(process.cwd(), "..", "uploads", "videos", fileName)
      ];

      for (const cand of candidatePaths) {
        if (existsSync(cand) && (await stat(cand)).size > 0) {
          resolvedInput = cand;
          break;
        }
      }

      if (resolvedInput === inputPath && (sourceVideoUrl.startsWith("http://") || sourceVideoUrl.startsWith("https://"))) {
        try {
          const resp = await axios.get(sourceVideoUrl, { responseType: "stream", timeout: 60000 });
          await pipeline(resp.data, createWriteStream(inputPath));
        } catch (dlErr) {
          console.warn("[AudioDrop] Local static video HTTP download failed:", dlErr);
        }
      }
    } else if (sourceVideoUrl.startsWith("http://") || sourceVideoUrl.startsWith("https://")) {
      const resp = await axios.get(sourceVideoUrl, { responseType: "stream", timeout: 60000 });
      await pipeline(resp.data, createWriteStream(inputPath));
    }

    if (!resolvedInput || !existsSync(resolvedInput)) {
      throw new AppError(422, `Source video file could not be resolved from ${sourceVideoUrl}`, "SOURCE_VIDEO_UNAVAILABLE");
    }

    const inputStat = await stat(resolvedInput);
    if (inputStat.size === 0) {
      throw new AppError(422, "Source video file is empty (0 bytes)", "SOURCE_VIDEO_EMPTY");
    }

    await runFfmpeg(resolvedInput, outputPath);

    if (!existsSync(outputPath)) {
      throw new AppError(500, "Audio conversion failed to create output file", "TRANSCODE_OUTPUT_MISSING");
    }

    const outputStat = await stat(outputPath);
    if (outputStat.size === 0) {
      throw new AppError(500, "Audio conversion produced a 0-byte voice note", "TRANSCODE_OUTPUT_EMPTY");
    }

    await copyFile(outputPath, finalLocalAudioPath);

    if (!existsSync(finalLocalAudioPath) || (await stat(finalLocalAudioPath)).size === 0) {
      throw new AppError(500, "Final voice note file could not be written to server audio storage", "FINAL_AUDIO_FILE_MISSING");
    }

    if (s3Client && env.S3_PUBLIC_BASE_URL) {
      try {
        const key = `audio/${outputAudioFileName}`;
        await s3Client.send(new PutObjectCommand({
          Bucket: env.S3_BUCKET,
          Key: key,
          Body: createReadStream(finalLocalAudioPath),
          ContentType: "audio/ogg"
        }));
        return { outputAudioUrl: publicStorageUrl(key), localFilePath: finalLocalAudioPath };
      } catch (err) {
        console.warn("[AudioDrop] S3 upload error, falling back to local static audio storage:", err);
      }
    }

    return { outputAudioUrl: `${getPublicApiUrl()}/uploads/audio/${outputAudioFileName}`, localFilePath: finalLocalAudioPath };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

export async function createUploadUrl(userId: string, fileName: string, contentType: string) {
  const sanitized = sanitizeFileName(fileName);
  const localFileName = `${nanoid()}-${userId}-${sanitized}`;

  if (s3Client && env.S3_PUBLIC_BASE_URL) {
    try {
      const key = `videos/${localFileName}`;
      const uploadUrl = await getSignedUrl(
        s3Client,
        new PutObjectCommand({
          Bucket: env.S3_BUCKET,
          Key: key,
          ContentType: contentType
        }),
        { expiresIn: 10 * 60 }
      );

      return {
        uploadUrl,
        fileUrl: publicStorageUrl(key),
        method: "PUT",
        headers: { "Content-Type": contentType }
      };
    } catch (err) {
      console.warn("[AudioDrop] S3 presigned URL error, falling back to local multipart upload:", err);
    }
  }

  const publicApiUrl = getPublicApiUrl();
  const fileUrl = `${publicApiUrl}/uploads/videos/${localFileName}`;

  return {
    uploadUrl: `${publicApiUrl}/videos/upload`,
    fileUrl,
    method: "POST",
    headers: { "Content-Type": "multipart/form-data" }
  };
}

export async function createConversion(userId: string, input: { fileName: string; sourceVideoUrl: string; durationSeconds: number }) {
  let user;
  try {
    user = await resetUsageIfNeeded(userId);
  } catch (error) {
    if (!isDemoMode) throw error;
    const devUser = findDevUser(userId);
    if (!devUser) throw error;
    const usage = getDevUsage(devUser);
    const isDevPremium = devUser.subscriptionTier === "premium" && devUser.subscriptionStatus === "active";

    if (!isDevPremium && input.durationSeconds > FREE_MAX_DURATION_SECONDS) {
      throw new AppError(402, "Free videos must be 5 minutes or less", "VIDEO_TOO_LONG");
    }

    if (!isDevPremium && usage.remainingToday === 0) {
      throw new AppError(402, "Daily conversion limit reached", "DAILY_LIMIT_REACHED");
    }

    if (devUser.whatsappStatus !== "connected") {
      throw new AppError(409, "WhatsApp Business account is not connected", "WHATSAPP_NOT_CONNECTED");
    }

    const conversion = createDevConversion(userId, input);
    if (!conversion) throw error;
    return conversion;
  }

  const isPremium = user.subscriptionTier === "premium" && user.subscriptionStatus === "active";
  const sysConfig = await prisma.systemConfig.findUnique({ where: { id: "default" } }).catch(() => null);
  const freeDailyLimit = sysConfig?.freeDailyLimit ?? FREE_DAILY_LIMIT;
  const freeMaxDuration = sysConfig?.freeMaxDurationSeconds ?? FREE_MAX_DURATION_SECONDS;
  const proMaxDuration = sysConfig?.proMaxDurationSeconds ?? 7200;

  const maxAllowedDuration = isPremium ? proMaxDuration : freeMaxDuration;
  if (input.durationSeconds > maxAllowedDuration) {
    const mins = Math.round(maxAllowedDuration / 60);
    throw new AppError(402, `Video duration exceeds limit (${mins} ${mins === 1 ? "minute" : "minutes"} max)`, "VIDEO_TOO_LONG");
  }

  if (!isPremium && user.dailyUsageCount >= freeDailyLimit) {
    throw new AppError(402, `Daily conversion limit reached (${freeDailyLimit} videos/day)`, "DAILY_LIMIT_REACHED");
  }

  const conversion = await prisma.conversion.create({
    data: {
      userId,
      fileName: input.fileName,
      sourceVideoUrl: input.sourceVideoUrl,
      durationSeconds: input.durationSeconds,
      status: "queued",
      sendStatus: "not_sent"
    }
  });

  try {
    await enqueueConversion(conversion.id, isPremium ? 1 : 5);
  } catch (error) {
    await prisma.conversion.update({
      where: { id: conversion.id },
      data: {
        status: "failed",
        sendStatus: "failed",
        errorMessage: error instanceof Error ? error.message : "Failed to enqueue conversion"
      }
    });
    throw new AppError(503, "Conversion queue is unavailable", "QUEUE_UNAVAILABLE");
  }

  return prisma.conversion.findUniqueOrThrow({ where: { id: conversion.id } });
}

export async function processConversion(conversionId: string) {
  const conversion = await prisma.conversion.update({
    where: { id: conversionId },
    data: { status: "processing", sendStatus: "sending" }
  });

  try {
    const { outputAudioUrl, localFilePath } = await transcodeVideoToVoiceNote(conversion.sourceVideoUrl, conversion.id);
    const message = await sendVoiceNote(conversion.userId, outputAudioUrl, localFilePath);

    await prisma.$transaction([
      prisma.conversion.update({
        where: { id: conversionId },
        data: {
          outputAudioUrl,
          status: "completed",
          sendStatus: "sent",
          providerMessageId: message.providerMessageId
        }
      }),
      prisma.user.update({
        where: { id: conversion.userId },
        data: { dailyUsageCount: { increment: 1 } }
      })
    ]);
  } catch (error) {
    await prisma.conversion.update({
      where: { id: conversionId },
      data: {
        status: "failed",
        sendStatus: "failed",
        errorMessage: error instanceof Error ? error.message : "Conversion failed"
      }
    });
    throw error;
  }
}

export async function resendConversionVoiceNote(userId: string, conversionId: string) {
  let conversion: any = null;
  try {
    conversion = await prisma.conversion.findFirstOrThrow({
      where: { id: conversionId, userId }
    });
  } catch (error) {
    if (!isDemoMode) throw error;
    conversion = getDevConversion(userId, conversionId);
    if (!conversion) throw new AppError(404, "Conversion not found", "CONVERSION_NOT_FOUND");
  }

  if (!conversion.outputAudioUrl) {
    throw new AppError(400, "Voice note audio is not available for resending", "AUDIO_NOT_READY");
  }

  const audioFileName = path.basename(conversion.outputAudioUrl.split("?")[0]);
  const candidatePaths = [
    path.join(process.cwd(), "uploads", "audio", audioFileName),
    path.join(process.cwd(), "apps", "api", "uploads", "audio", audioFileName),
    path.join(process.cwd(), "..", "..", "uploads", "audio", audioFileName)
  ];

  let localFilePath: string | undefined = undefined;
  for (const cand of candidatePaths) {
    if (existsSync(cand) && (await stat(cand)).size > 0) {
      localFilePath = cand;
      break;
    }
  }

  const message = await sendVoiceNote(userId, conversion.outputAudioUrl, localFilePath);

  try {
    return await prisma.conversion.update({
      where: { id: conversionId },
      data: {
        sendStatus: "sent",
        providerMessageId: message.providerMessageId
      }
    });
  } catch (dbErr) {
    return { ...conversion, sendStatus: "sent", providerMessageId: message.providerMessageId };
  }
}

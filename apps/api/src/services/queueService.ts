import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { env, isDemoMode } from "../config/env.js";

export const connection = isDemoMode ? null : new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
export const conversionQueue = connection ? new Queue("conversions", { connection }) : null;

export async function enqueueConversion(conversionId: string, priority = 5) {
  if (isDemoMode || !conversionQueue) {
    const { processConversion } = await import("./conversionService.js");
    processConversion(conversionId).catch((err) => console.error("Realtime conversion error:", err));
    return;
  }

  try {
    await conversionQueue.add("convert-and-send", { conversionId }, { priority, attempts: 3, backoff: { type: "exponential", delay: 5000 } });
  } catch (err) {
    console.warn("[AudioDrop] Could not enqueue to Redis, processing conversion directly:", err);
    const { processConversion } = await import("./conversionService.js");
    processConversion(conversionId).catch((err) => console.error("Direct fallback conversion error:", err));
  }
}

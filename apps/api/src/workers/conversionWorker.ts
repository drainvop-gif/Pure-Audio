import { Worker } from "bullmq";
import { connection } from "../services/queueService.js";
import { processConversion } from "../services/conversionService.js";

let workerInstance: Worker | null = null;

export function startConversionWorker() {
  if (workerInstance) return workerInstance;
  if (!connection) {
    console.warn("[AudioDrop] Redis connection not configured. Conversion queue worker skipped.");
    return null;
  }

  workerInstance = new Worker("conversions", async (job) => processConversion(job.data.conversionId), { connection });
  workerInstance.on("failed", (job, error) => {
    console.error(`[AudioDrop] Conversion job ${job?.id} failed:`, error);
  });
  console.log("[AudioDrop] Background conversion queue worker started.");
  return workerInstance;
}

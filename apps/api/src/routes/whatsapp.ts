import { Router } from "express";
import { z } from "zod";
import crypto from "node:crypto";
import { env, isDemoMode } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { completeWhatsAppOnboarding, processWhatsAppWebhook, startWhatsAppOnboarding } from "../services/whatsappService.js";
import { sendError } from "../utils/http.js";

import { getWhatsAppStatus } from "../services/whatsappClient.js";

export const whatsappRouter = Router();

whatsappRouter.get("/status", (_req, res) => {
  res.json(getWhatsAppStatus());
});

whatsappRouter.get("/qr", (_req, res) => {
  const { status, qrDataUrl } = getWhatsAppStatus();
  if (status === "ready" || status === "authenticated") {
    return res.send(`
      <!DOCTYPE html>
      <html>
        <head><title>AudioDrop Admin WhatsApp Status</title></head>
        <body style="font-family: sans-serif; text-align: center; padding: 40px; background: #0b141a; color: #fff;">
          <h1 style="color: #25D366;">WhatsApp Admin Connected!</h1>
          <p>AudioDrop WhatsApp client is active and ready to process activation codes and send voice notes.</p>
        </body>
      </html>
    `);
  }

  if (!qrDataUrl) {
    return res.send(`
      <!DOCTYPE html>
      <html>
        <head><title>AudioDrop Admin WhatsApp QR</title><meta http-equiv="refresh" content="3"></head>
        <body style="font-family: sans-serif; text-align: center; padding: 40px; background: #0b141a; color: #fff;">
          <h1>AudioDrop Admin WhatsApp Status: ${status}</h1>
          <p>Generating QR code... Page will refresh automatically.</p>
        </body>
      </html>
    `);
  }

  res.send(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>AudioDrop Admin WhatsApp Pairing</title>
        <meta http-equiv="refresh" content="15">
      </head>
      <body style="font-family: sans-serif; text-align: center; padding: 40px; background: #0b141a; color: #fff;">
        <h1 style="color: #25D366;">AudioDrop Admin WhatsApp Pairing</h1>
        <p style="font-size: 18px; color: #8696a0;">Scan this QR code using WhatsApp on the admin phone (Linked Devices):</p>
        <div style="background: white; display: inline-block; padding: 20px; border-radius: 16px; margin: 20px 0;">
          <img src="${qrDataUrl}" alt="WhatsApp QR Code" style="width: 280px; height: 280px;" />
        </div>
        <p style="color: #8696a0;">Status: <strong>${status}</strong></p>
      </body>
    </html>
  `);
});

function hasValidMetaSignature(rawBody: Buffer | undefined, signature: string | undefined) {
  if (!env.META_APP_SECRET) return true;
  if (!rawBody || !signature?.startsWith("sha256=")) return false;

  const expected = crypto.createHmac("sha256", env.META_APP_SECRET).update(rawBody).digest("hex");
  const received = signature.slice("sha256=".length);
  const expectedBuffer = Buffer.from(expected, "hex");
  const receivedBuffer = Buffer.from(received, "hex");
  return expectedBuffer.length === receivedBuffer.length && crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
}

whatsappRouter.get("/webhook", (req, res) => {
  const mode = String(req.query["hub.mode"] ?? "");
  const token = String(req.query["hub.verify_token"] ?? "");
  const challenge = String(req.query["hub.challenge"] ?? "");

  if (mode === "subscribe" && token && token === env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }

  return res.status(403).send("Forbidden");
});

whatsappRouter.post("/webhook", async (req, res) => {
  try {
    const signature = req.header("x-hub-signature-256");
    if (!hasValidMetaSignature(req.rawBody, signature)) {
      return res.status(401).json({ message: "Invalid webhook signature" });
    }

    const results = await processWhatsAppWebhook(req.body);
    res.json({ received: true, results });
  } catch (error) {
    sendError(res, error);
  }
});

whatsappRouter.post("/onboarding/start", requireAuth, async (req, res) => {
  try {
    res.json(await startWhatsAppOnboarding(req.user!.id));
  } catch (error) {
    sendError(res, error);
  }
});

whatsappRouter.post("/onboarding/complete", requireAuth, async (req, res) => {
  try {
    const payload = z.object({
      wabaId: z.string().optional(),
      phoneNumberId: z.string().optional(),
      businessId: z.string().optional(),
      code: z.string().optional()
    }).parse(req.body);
    const account = await completeWhatsAppOnboarding(req.user!.id, payload);
    res.json({ account });
  } catch (error) {
    sendError(res, error);
  }
});

whatsappRouter.get("/dev-connect", async (req, res) => {
  if (!isDemoMode) return res.status(404).send("Not found");
  const userId = String(req.query.userId ?? "");
  if (!userId) return res.status(400).send("Missing userId");
  await completeWhatsAppOnboarding(userId, {});
  res.send("WhatsApp Business connected. You can return to AudioDrop.");
});


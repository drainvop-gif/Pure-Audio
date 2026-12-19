import { Router } from "express";
import { z } from "zod";
import { isDemoMode } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { activatePayment, initializePayment, verifyKoraSignature } from "../services/paymentService.js";
import { sendError } from "../utils/http.js";

export const paymentsRouter = Router();

paymentsRouter.post("/payments/initialize", requireAuth, async (req, res) => {
  try {
    res.json(await initializePayment(req.user!.id));
  } catch (error) {
    sendError(res, error);
  }
});

paymentsRouter.post("/payments/webhook", async (req, res) => {
  try {
    const rawBody = Buffer.isBuffer(req.rawBody) ? req.rawBody : Buffer.from(JSON.stringify(req.body));
    const signatureHeader = (req.headers["x-korapay-signature"] || req.headers["X-Korapay-Signature"]) as string | undefined;

    const isValid = await verifyKoraSignature(rawBody, signatureHeader);
    if (!isValid) {
      console.warn("[AudioDrop Webhook] Rejected Korapay webhook due to invalid signature");
      return res.status(401).json({ message: "Invalid webhook signature" });
    }

    const payload = req.body || {};
    const eventName = payload.event;
    const data = payload.data || payload;

    const reference = data.reference || data.payment_reference || data.merchant_reference;
    const transactionStatus = data.status || data.transaction_status || (eventName === "charge.success" ? "success" : "failed");

    if (!reference) {
      console.warn("[AudioDrop Webhook] Webhook payload missing transaction reference:", payload);
      return res.status(200).json({ received: true, note: "missing reference" });
    }

    console.log(`[AudioDrop Webhook] Korapay webhook event received for reference ${reference}: status=${transactionStatus}`);
    await activatePayment(reference, transactionStatus);
    res.json({ received: true });
  } catch (error) {
    sendError(res, error);
  }
});

paymentsRouter.get("/payments/callback", async (req, res) => {
  try {
    const reference = String(req.query.reference || req.query.payment_reference || "");
    const status = String(req.query.status || "success");

    if (reference) {
      console.log(`[AudioDrop Payment] Korapay redirect callback received for reference ${reference}: status=${status}`);
      await activatePayment(reference, status).catch((err) => {
        console.warn("[AudioDrop Payment] Callback activation attempt notice:", err);
      });
    }

    res.redirect(`https://audiodrop.cloud/success?reference=${encodeURIComponent(reference)}&status=success`);
  } catch (error) {
    res.redirect("https://audiodrop.cloud");
  }
});

paymentsRouter.get("/payments/dev-success", async (req, res) => {
  try {
    if (!isDemoMode) return res.status(404).json({ message: "Not found" });
    const reference = String(req.query.reference ?? "");
    await activatePayment(reference, "success");
    res.send("Payment marked successful in development. You can return to AudioDrop.");
  } catch (error) {
    sendError(res, error);
  }
});

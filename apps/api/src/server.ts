import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env, getPublicApiUrl, isProduction } from "./config/env.js";
import { authRouter } from "./routes/auth.js";
import { paymentsRouter } from "./routes/payments.js";
import { userRouter } from "./routes/user.js";
import { videosRouter } from "./routes/videos.js";
import { whatsappRouter } from "./routes/whatsapp.js";

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
    }
  }
}

import path from "node:path";
import { existsSync, mkdirSync } from "node:fs";

const uploadsDir = path.join(process.cwd(), "uploads");
mkdirSync(path.join(uploadsDir, "videos"), { recursive: true });
mkdirSync(path.join(uploadsDir, "audio"), { recursive: true });

const altUploadsDir = path.join(process.cwd(), "apps", "api", "uploads");
if (existsSync(altUploadsDir)) {
  mkdirSync(path.join(altUploadsDir, "videos"), { recursive: true });
  mkdirSync(path.join(altUploadsDir, "audio"), { recursive: true });
}

const app = express();
app.use(
  helmet({
    crossOriginResourcePolicy: false,
    crossOriginOpenerPolicy: false,
    contentSecurityPolicy: false
  })
);

app.use((req, res, next) => {
  const origin = req.headers.origin || "*";
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, PUT, PATCH, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, Accept");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  next();
});
app.use(morgan(isProduction ? "combined" : "dev"));
app.use(
  express.json({
    verify: (req, _res, buf) => {
      (req as express.Request).rawBody = Buffer.from(buf);
    }
  })
);

app.use("/uploads", express.static(uploadsDir));
if (existsSync(altUploadsDir)) {
  app.use("/uploads", express.static(altUploadsDir));
}

import { initWhatsAppClient } from "./services/whatsappClient.js";
import { startConversionWorker } from "./workers/conversionWorker.js";

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "audio-drop-api" });
});

import { adminRouter } from "./routes/admin.js";

app.use("/auth", authRouter);
app.use("/", userRouter);
app.use("/", videosRouter);
app.use("/", paymentsRouter);
app.use("/whatsapp", whatsappRouter);
app.use("/admin", adminRouter);

app.listen(env.PORT, () => {
  console.log(`AudioDrop API listening on ${getPublicApiUrl()}`);
  initWhatsAppClient();
  startConversionWorker();
});

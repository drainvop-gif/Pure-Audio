import "dotenv/config";
import { z } from "zod";

const optionalString = z.preprocess((value) => (value === "" ? undefined : value), z.string().optional());

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DEMO_MODE: z.enum(["true", "false"]).default("false"),
  PORT: z.coerce.number().default(4000),
  APP_URL: z.string().url().default("http://localhost:8081"),
  API_URL: z.string().url().default("http://localhost:4000"),
  CORS_ORIGIN: z.string().default("*"),
  DATABASE_URL: z.string().min(1).default("postgresql://postgres:postgres@localhost:5432/audio_drop"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  JWT_ACCESS_SECRET: z.string().min(16).default("dev-access-secret-change-me"),
  JWT_REFRESH_SECRET: z.string().min(16).default("dev-refresh-secret-change-me"),
  OTP_DEV_CODE: z.string().length(6).default("123456"),
  OTP_DELIVERY_WEBHOOK_URL: optionalString,
  KORA_PUBLIC_KEY: optionalString,
  KORA_SECRET_KEY: optionalString,
  KORA_WEBHOOK_SECRET: optionalString,
  KORA_CALLBACK_URL: optionalString,
  META_APP_ID: optionalString,
  META_CONFIG_ID: optionalString,
  META_APP_SECRET: optionalString,
  META_GRAPH_VERSION: z.string().default("v20.0"),
  WHATSAPP_ACCESS_TOKEN: optionalString,
  WHATSAPP_PHONE_NUMBER_ID: optionalString,
  WHATSAPP_BUSINESS_PHONE_NUMBER: z.string().default("+14353400251"),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: optionalString,
  S3_ENDPOINT: optionalString,
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: z.string().default("audio-drop"),
  S3_ACCESS_KEY_ID: optionalString,
  S3_SECRET_ACCESS_KEY: optionalString,
  S3_PUBLIC_BASE_URL: optionalString,
  FFMPEG_PATH: z.string().default("ffmpeg")
}).superRefine((env, ctx) => {
  if (env.NODE_ENV !== "production") return;

  if (env.DEMO_MODE === "true") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["DEMO_MODE"],
      message: "DEMO_MODE cannot be enabled in production"
    });
  }

  const requiredInProduction: Array<keyof typeof env> = [
    "DATABASE_URL",
    "JWT_ACCESS_SECRET",
    "JWT_REFRESH_SECRET"
  ];

  for (const key of requiredInProduction) {
    if (!env[key]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `${key} is required in production`
      });
    }
  }

  if (env.JWT_ACCESS_SECRET === "dev-access-secret-change-me") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["JWT_ACCESS_SECRET"], message: "JWT_ACCESS_SECRET must be changed in production" });
  }

  if (env.JWT_REFRESH_SECRET === "dev-refresh-secret-change-me") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["JWT_REFRESH_SECRET"], message: "JWT_REFRESH_SECRET must be changed in production" });
  }

  const insecureValues: Array<[keyof typeof env, string | undefined, string]> = [
    ["APP_URL", env.APP_URL, "must not point to localhost in production"],
    ["API_URL", env.API_URL, "must not point to localhost in production"],
    ["JWT_ACCESS_SECRET", env.JWT_ACCESS_SECRET, "must be a real random secret in production"],
    ["JWT_REFRESH_SECRET", env.JWT_REFRESH_SECRET, "must be a real random secret in production"]
  ];

  for (const [key, value, message] of insecureValues) {
    const normalized = value?.toLowerCase() ?? "";
    if (
      normalized.includes("localhost") ||
      normalized.includes("127.0.0.1") ||
      normalized.includes("replace-with") ||
      normalized.includes("change-me")
    ) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message });
    }
  }
});

export const env = schema.parse(process.env);
export const isProduction = env.NODE_ENV === "production";
export const isDemoMode = env.DEMO_MODE === "true";

export const getPublicApiUrl = () => {
  const url = process.env.API_URL || env.API_URL;
  if (url && !url.includes("localhost") && !url.includes("127.0.0.1")) {
    return url.replace(/\/$/, "");
  }
  if (isProduction) {
    return "https://api.audiodrop.cloud";
  }
  return (url || "https://api.audiodrop.cloud").replace(/\/$/, "");
};

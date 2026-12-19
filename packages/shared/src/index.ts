export type SubscriptionTier = "free" | "premium";
export type SubscriptionStatus = "active" | "inactive" | "past_due" | "cancelled";
export type WhatsAppConnectionStatus = "not_connected" | "pending" | "connected" | "failed";
export type ConversionStatus = "queued" | "processing" | "completed" | "failed";
export type SendStatus = "not_sent" | "sending" | "sent" | "failed";

export interface UserProfile {
  id: string;
  phone: string;
  displayName: string | null;
  subscriptionTier: SubscriptionTier;
  subscriptionStatus: SubscriptionStatus;
  whatsappStatus: WhatsAppConnectionStatus;
}

export interface UsageSummary {
  tier: SubscriptionTier;
  usedToday: number;
  dailyLimit: number | null;
  remainingToday: number | null;
  maxFreeDurationSeconds: number;
  resetAt: string;
}

export interface ConversionItem {
  id: string;
  fileName: string;
  durationSeconds: number;
  sourceVideoUrl: string;
  outputAudioUrl: string | null;
  status: ConversionStatus;
  sendStatus: SendStatus;
  providerMessageId: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

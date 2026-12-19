import type { AuthTokens, ConversionItem, UsageSummary, UserProfile } from "@audio-drop/shared";

export interface AuthResponse {
  tokens: AuthTokens;
  user: UserProfile;
}

export interface WhatsAppActivationStartResponse {
  activationId: string;
  code: string;
  message: string;
  whatsappUrl: string;
  expiresAt: string;
}

export type WhatsAppActivationStatusResponse =
  | { status: "pending" }
  | ({ status: "verified" } & AuthResponse);

export interface UploadUrlResponse {
  uploadUrl: string;
  fileUrl: string;
  method: "PUT" | "POST";
  headers: Record<string, string>;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface PaymentInitializeResponse {
  reference: string;
  amount: number;
  currency: "NGN" | "USD";
  checkoutUrl: string;
  publicKey?: string;
}

export type { AuthTokens, ConversionItem, UsageSummary, UserProfile };

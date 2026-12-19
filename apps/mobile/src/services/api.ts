import axios from "axios";
import type { AuthResponse, PaymentInitializeResponse, UploadUrlResponse, WhatsAppActivationStartResponse, WhatsAppActivationStatusResponse } from "../types/api";
import type { ConversionItem, UsageSummary, UserProfile } from "@audio-drop/shared";
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from "./storage";

export const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL ?? "https://api.audiodrop.cloud",
  timeout: 20000
});

api.interceptors.request.use(async (config) => {
  const token = await getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let isRefreshing = false;
let refreshSubscribers: ((token: string) => void)[] = [];

function onRefreshed(token: string) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry && !originalRequest.url?.includes("/auth/")) {
      if (isRefreshing) {
        return new Promise((resolve) => {
          refreshSubscribers.push((newToken: string) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            resolve(api(originalRequest));
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshToken = await getRefreshToken();
        if (!refreshToken) {
          await clearTokens();
          return Promise.reject(error);
        }

        const res = await axios.post<{ tokens: { accessToken: string; refreshToken: string } }>(
          `${api.defaults.baseURL}/auth/refresh`,
          { refreshToken }
        );

        if (res.data?.tokens) {
          await saveTokens(res.data.tokens);
          onRefreshed(res.data.tokens.accessToken);
          originalRequest.headers.Authorization = `Bearer ${res.data.tokens.accessToken}`;
          return api(originalRequest);
        }
      } catch (refreshErr) {
        await clearTokens();
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);

import { Platform } from "react-native";

export const apiClient = {
  requestOtp: (phone: string) => api.post<{ message: string; devCode?: string }>("/auth/request-otp", { phone }).then((r) => r.data),
  verifyOtp: (phone: string, code: string) => api.post<AuthResponse>("/auth/verify-otp", { phone, code }).then((r) => r.data),
  startWhatsAppActivation: (phone?: string) => api.post<WhatsAppActivationStartResponse>("/auth/whatsapp-activation/start", phone ? { phone } : {}).then((r) => r.data),
  whatsappActivationStatus: (activationId: string) => api.get<WhatsAppActivationStatusResponse>(`/auth/whatsapp-activation/${activationId}`).then((r) => r.data),
  completeDemoWhatsAppActivation: (activationId: string) => api.post<AuthResponse & { status: "verified" }>(`/auth/whatsapp-activation/${activationId}/dev-complete`).then((r) => r.data),
  me: () => api.get<{ user: UserProfile }>("/me").then((r) => r.data.user),
  updatePhone: (phone: string) => api.post<AuthResponse>("/me/phone", { phone }).then((r) => r.data),
  adminLogin: (email: string, password: string) => api.post<AuthResponse>("/admin/auth/login", { email, password }).then((r) => r.data),
  adminForgotPassword: (email: string) => api.post<{ message: string; devResetCode?: string }>("/admin/auth/forgot-password", { email }).then((r) => r.data),
  adminResetPassword: (payload: { email: string; code: string; newPassword: string }) => api.post<{ message: string }>("/admin/auth/reset-password", payload).then((r) => r.data),
  adminGetConfig: () => api.get<{ config: any }>("/admin/config").then((r) => r.data.config),
  adminUpdateConfig: (payload: any) => api.put<{ message: string; config: any }>("/admin/config", payload).then((r) => r.data),
  adminGetTransactions: (page = 1) => api.get<{ transactions: any[]; pagination: any }>(`/admin/transactions?page=${page}`).then((r) => r.data),
  adminGetStats: () => api.get<{ stats: any }>("/admin/stats").then((r) => r.data.stats),
  adminPurgeStorage: () => api.post<{ message: string; videoCount: number; audioCount: number }>("/admin/storage/purge").then((r) => r.data),
  usage: () => api.get<{ usage: UsageSummary }>("/usage").then((r) => r.data.usage),
  startWhatsApp: () => api.post<{ onboardingUrl: string }>("/whatsapp/onboarding/start").then((r) => r.data),
  completeWhatsApp: () => api.post("/whatsapp/onboarding/complete", {}).then((r) => r.data),
  uploadUrl: (payload: { fileName: string; contentType: string }) => api.post<UploadUrlResponse>("/videos/upload-url", payload).then((r) => r.data),
  uploadVideo: async (fileOrUri: File | Blob | string, fileName: string, mimeType: string) => {
    const safeType = mimeType || (fileOrUri instanceof File ? fileOrUri.type : "") || "video/mp4";
    const safeName = fileName || "mobile-upload.mp4";

    const upload = await apiClient.uploadUrl({ fileName: safeName, contentType: safeType });

    if (upload.method === "PUT") {
      let bodyData: Blob | File | ArrayBuffer;
      if (typeof File !== "undefined" && fileOrUri instanceof File) {
        bodyData = fileOrUri;
      } else if (typeof Blob !== "undefined" && fileOrUri instanceof Blob) {
        bodyData = fileOrUri;
      } else if (typeof fileOrUri === "string") {
        const resp = await fetch(fileOrUri);
        bodyData = await resp.blob();
      } else {
        throw new Error("Invalid file source for upload");
      }

      await axios.put(upload.uploadUrl, bodyData, {
        headers: {
          "Content-Type": safeType
        },
        timeout: 600000
      });

      return {
        uploadUrl: upload.uploadUrl,
        fileUrl: upload.fileUrl,
        fileName: safeName,
        mimeType: safeType
      };
    }

    const token = await getAccessToken();
    const targetUrl = upload.uploadUrl || `${api.defaults.baseURL}/videos/upload`;

    let fileUrl = upload.fileUrl;
    let resFileName = safeName;
    let resMimeType = safeType;

    if (Platform.OS !== "web" && typeof fileOrUri === "string" && !fileOrUri.startsWith("http://") && !fileOrUri.startsWith("https://")) {
      const formData = new FormData();
      formData.append("video", {
        uri: fileOrUri,
        name: safeName,
        type: safeType
      } as unknown as Blob);

      const resp = await fetch(targetUrl, {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: formData
      });

      if (!resp.ok) {
        const errorText = await resp.text().catch(() => "");
        throw new Error(`Upload failed (${resp.status}): ${errorText || resp.statusText}`);
      }

      const resData = await resp.json();
      fileUrl = resData.fileUrl || upload.fileUrl;
      resFileName = resData.fileName || safeName;
      resMimeType = resData.mimeType || safeType;
    } else {
      const formData = new FormData();
      if (typeof File !== "undefined" && fileOrUri instanceof File) {
        formData.append("video", fileOrUri, safeName);
      } else if (typeof Blob !== "undefined" && fileOrUri instanceof Blob) {
        formData.append("video", fileOrUri, safeName);
      } else if (typeof fileOrUri === "string") {
        try {
          const resp = await fetch(fileOrUri);
          const blob = await resp.blob();
          formData.append("video", blob, safeName);
        } catch (err) {
          console.warn("[AudioDrop Uploader] Blob fetch failed, appending string URI:", err);
          formData.append("video", fileOrUri as string);
        }
      }

      const res = await axios.post<UploadUrlResponse>(
        targetUrl,
        formData,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          timeout: 600000
        }
      );

      fileUrl = res.data.fileUrl || upload.fileUrl;
      resFileName = res.data.fileName || safeName;
      resMimeType = res.data.mimeType || safeType;
    }

    return {
      uploadUrl: targetUrl,
      fileUrl,
      fileName: resFileName,
      mimeType: resMimeType
    };
  },
  convert: (payload: { fileName: string; sourceVideoUrl: string; durationSeconds: number }) =>
    api.post<{ conversion: ConversionItem }>("/videos/convert", payload).then((r) => r.data.conversion),
  conversions: () => api.get<{ conversions: ConversionItem[] }>("/conversions").then((r) => r.data.conversions),
  conversion: (id: string) => api.get<{ conversion: ConversionItem }>(`/conversions/${id}`).then((r) => r.data.conversion),
  resendVoiceNote: (id: string) => api.post<{ conversion: ConversionItem; message: string }>(`/conversions/${id}/resend`).then((r) => r.data),
  deleteConversion: (id: string) => api.delete(`/conversions/${id}`),
  initializePayment: () => api.post<PaymentInitializeResponse>("/payments/initialize").then((r) => r.data),
  subscription: () => api.get("/subscription").then((r) => r.data)
};

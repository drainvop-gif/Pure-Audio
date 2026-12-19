import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { UserProfile } from "@audio-drop/shared";
import { apiClient } from "../services/api";
import { clearTokens, getAccessToken, saveTokens } from "../services/storage";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  signIn: (phone: string, code: string) => Promise<void>;
  signInWithWhatsAppActivation: (activationId: string) => Promise<void>;
  completeDemoWhatsAppActivation: (activationId: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const profile = await apiClient.me();
    setUser(profile);
  }, []);

  useEffect(() => {
    let mounted = true;
    getAccessToken()
      .then(async (token) => {
        if (token) {
          try {
            await refreshProfile();
          } catch (err) {
            console.warn("[AudioDrop Auth] Failed to restore session token:", err);
            await clearTokens().catch(() => undefined);
          }
        }
      })
      .catch(() => clearTokens().catch(() => undefined))
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [refreshProfile]);

  const signIn = useCallback(async (phone: string, code: string) => {
    await clearTokens();
    const response = await apiClient.verifyOtp(phone, code);
    await saveTokens(response.tokens);
    setUser(response.user);
  }, []);

  const signInWithWhatsAppActivation = useCallback(async (activationId: string) => {
    const response = await apiClient.whatsappActivationStatus(activationId);
    if (response.status !== "verified") throw new Error("Activation is still pending");
    await clearTokens();
    await saveTokens(response.tokens);
    setUser(response.user);
  }, []);

  const completeDemoWhatsAppActivation = useCallback(async (activationId: string) => {
    const response = await apiClient.completeDemoWhatsAppActivation(activationId);
    await clearTokens();
    await saveTokens(response.tokens);
    setUser(response.user);
  }, []);

  const signOut = useCallback(async () => {
    await clearTokens();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, signIn, signInWithWhatsAppActivation, completeDemoWhatsAppActivation, refreshProfile, signOut }),
    [user, loading, signIn, signInWithWhatsAppActivation, completeDemoWhatsAppActivation, refreshProfile, signOut]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

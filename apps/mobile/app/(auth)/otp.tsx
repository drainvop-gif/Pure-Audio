import React, { useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Card, Screen, ScreenHeader } from "../../src/components/ui";
import { useAuth } from "../../src/context/AuthContext";
import { useToast } from "../../src/context/ToastContext";
import { isDemoMode } from "../../src/config/app";
import { colors } from "../../src/theme/colors";

export default function OtpScreen() {
  const { phone, activationId, activationMessage, whatsappUrl } = useLocalSearchParams<{
    phone: string;
    activationId?: string;
    activationMessage?: string;
    whatsappUrl?: string;
  }>();
  const [loading, setLoading] = useState(false);
  const auth = useAuth();
  const { showError, showSuccess } = useToast();

  async function openWhatsApp() {
    if (!whatsappUrl && !activationMessage) {
      showError("Activation link unavailable", "Go back and start verification again.");
      return;
    }
    let adminPhone = "2348145252265";
    if (whatsappUrl && whatsappUrl.includes("wa.me/")) {
      const extracted = whatsappUrl.split("wa.me/")[1]?.split("?")[0]?.replace(/\D/g, "");
      if (extracted) adminPhone = extracted;
    }
    const msg = activationMessage || "Activation Code";
    const textParam = encodeURIComponent(msg);
    const nativeAppUrl = `whatsapp://send?phone=${adminPhone}&text=${textParam}`;
    const apiWebUrl = `https://api.whatsapp.com/send?phone=${adminPhone}&text=${textParam}`;
    const targetWebUrl = whatsappUrl || `https://wa.me/${adminPhone}?text=${textParam}`;

    try {
      const canOpen = await Linking.canOpenURL(nativeAppUrl);
      if (canOpen) {
        await Linking.openURL(nativeAppUrl);
        return;
      }
    } catch {
      // Fallback
    }

    try {
      await Linking.openURL(nativeAppUrl);
    } catch {
      try {
        await Linking.openURL(apiWebUrl);
      } catch {
        await Linking.openURL(targetWebUrl);
      }
    }
  }

  async function submit(silent = false) {
    if (!activationId) {
      if (!silent) showError("Activation expired", "Go back and start verification again.");
      return;
    }

    if (!silent) setLoading(true);
    try {
      await auth.signInWithWhatsAppActivation(activationId);
      showSuccess("WhatsApp verified", "Your converted voice notes will be sent to this number.");
      router.replace("/(tabs)");
    } catch (error) {
      if (silent) return;
      const message = typeof error === "object" && error && "response" in error
        ? ((error as { response?: { data?: { message?: string } } }).response?.data?.message ?? "Send the WhatsApp activation message, then try again.")
        : "Send the WhatsApp activation message, then try again.";
      showError("Still waiting", message);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function completeDemo() {
    if (!activationId) return;
    setLoading(true);
    try {
      await auth.completeDemoWhatsAppActivation(activationId);
      showSuccess("WhatsApp verified", "Demo account is ready.");
      router.replace("/(tabs)");
    } catch {
      showError("Demo verification failed", "Start verification again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Immediate initial check
    submit(true);
    const poller = setInterval(() => {
      submit(true);
    }, 1200);
    return () => clearInterval(poller);
  }, [activationId]);

  return (
    <Screen>
      <View style={{ gap: 18 }}>
        <ScreenHeader title="Send activation message" subtitle={`Use WhatsApp from ${phone}.`} />
        <Card>
          <Text style={{ color: colors.ink, fontWeight: "900", fontSize: 16 }}>Message to send</Text>
          <Text selectable style={{ color: colors.ink, marginTop: 12, lineHeight: 22, fontWeight: "700" }}>{activationMessage}</Text>
        </Card>
        
        <View style={{ backgroundColor: "#EAFBF1", padding: 14, borderRadius: 12, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#10B981" }} />
          <Text style={{ color: colors.brandDark, fontWeight: "700", flex: 1, fontSize: 14 }}>
            ⚡ Real-time verification active... Once you press Send in WhatsApp, this screen logs you in automatically.
          </Text>
        </View>
      </View>
      <View style={{ gap: 12, marginTop: 24 }}>
        <Button title="Open WhatsApp Again" onPress={openWhatsApp} />
        {isDemoMode ? <Button title="Complete Demo Verification" variant="secondary" loading={loading} disabled={loading} onPress={completeDemo} /> : null}
      </View>
    </Screen>
  );
}

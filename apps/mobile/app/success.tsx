import React, { useState } from "react";
import { Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CheckCircle2, MessageCircle, PlayCircle, ShieldCheck, Upload } from "../src/components/icons";
import { Button, Card, Screen } from "../src/components/ui";
import { apiClient } from "../src/services/api";
import { useToast } from "../src/context/ToastContext";
import { colors } from "../src/theme/colors";

export default function SuccessScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [resending, setResending] = useState(false);
  const { showError, showSuccess } = useToast();

  async function handleResend() {
    if (!id) {
      router.replace("/(tabs)/history");
      return;
    }

    setResending(true);
    try {
      await apiClient.resendVoiceNote(id);
      showSuccess("Voice Note Resent!", "Voice note delivered to your WhatsApp number.");
    } catch (err: any) {
      showError("Resend Failed", err?.response?.data?.message || "Could not resend voice note to WhatsApp.");
    } finally {
      setResending(false);
    }
  }

  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: "center", gap: 24 }}>
        {/* Victory Glow Badge */}
        <View style={{ alignItems: "center" }}>
          <View
            style={{
              width: 104,
              height: 104,
              borderRadius: 52,
              backgroundColor: "#DCFCE7",
              alignItems: "center",
              justifyContent: "center",
              shadowColor: "#10B981",
              shadowOffset: { width: 0, height: 10 },
              shadowOpacity: 0.25,
              shadowRadius: 20,
              elevation: 8
            }}
          >
            <View
              style={{
                width: 76,
                height: 76,
                borderRadius: 38,
                backgroundColor: "#10B981",
                alignItems: "center",
                justifyContent: "center"
              }}
            >
              <CheckCircle2 color="#FFFFFF" size={48} />
            </View>
          </View>
        </View>

        {/* Success Header */}
        <View style={{ alignItems: "center", gap: 8 }}>
          <Text style={{ fontSize: 32, fontWeight: "900", color: colors.ink, textAlign: "center" }}>
            Voice Note Delivered! 🎉
          </Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              backgroundColor: "#D1FAE5",
              paddingHorizontal: 14,
              paddingVertical: 6,
              borderRadius: 20
            }}
          >
            <MessageCircle color="#047857" size={16} />
            <Text style={{ color: "#047857", fontWeight: "800", fontSize: 13 }}>
              Sent as Native WhatsApp Voice Note
            </Text>
          </View>
        </View>

        {/* WOW Success Card */}
        <Card style={{ backgroundColor: "#FFFFFF", borderColor: "#A7F3D0", borderWidth: 1, borderRadius: 24, padding: 22 }}>
          <Text style={{ color: colors.muted, lineHeight: 22, textAlign: "center", fontSize: 15, marginBottom: 18 }}>
            Your video audio was cleanly extracted, converted to high-definition OPUS voice format, and transmitted directly to WhatsApp.
          </Text>

          {/* Stats Grid */}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1, backgroundColor: "#F0FDF4", padding: 12, borderRadius: 14, alignItems: "center" }}>
              <ShieldCheck color="#10B981" size={22} />
              <Text style={{ color: colors.ink, fontWeight: "800", fontSize: 13, marginTop: 6 }}>100% OPUS</Text>
              <Text style={{ color: colors.muted, fontSize: 11 }}>HD Voice Note</Text>
            </View>

            <View style={{ flex: 1, backgroundColor: "#F0FDF4", padding: 12, borderRadius: 14, alignItems: "center" }}>
              <PlayCircle color="#10B981" size={22} />
              <Text style={{ color: colors.ink, fontWeight: "800", fontSize: 13, marginTop: 6 }}>Instant PTT</Text>
              <Text style={{ color: colors.muted, fontSize: 11 }}>Auto-Playable</Text>
            </View>
          </View>
        </Card>
      </View>

      {/* Action Buttons */}
      <View style={{ gap: 12, marginBottom: 12 }}>
        {id ? (
          <Button
            title="Resend Voice Note to WhatsApp"
            icon={<MessageCircle color={colors.white} size={20} />}
            loading={resending}
            disabled={resending}
            onPress={handleResend}
          />
        ) : null}
        <Button
          title="Convert Another Video"
          icon={<Upload color={colors.white} size={20} />}
          variant={id ? "secondary" : "primary"}
          onPress={() => router.replace("/upload")}
        />
        <Button
          title="View Conversion History"
          variant="secondary"
          onPress={() => router.replace("/(tabs)/history")}
        />
      </View>
    </Screen>
  );
}

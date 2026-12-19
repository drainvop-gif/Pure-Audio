import React, { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { AudioWaveform } from "../src/components/icons";
import { apiClient } from "../src/services/api";
import { Card, ProgressBar, Screen, ScreenHeader } from "../src/components/ui";
import { useToast } from "../src/context/ToastContext";
import { colors } from "../src/theme/colors";

const stages = ["Queued", "Extracting audio", "Encoding voice note", "Sending to WhatsApp", "Delivered"];

function estimateTotalSeconds(durationSeconds: number) {
  return Math.max(18, Math.min(120, Math.ceil(durationSeconds * 0.45) + 14));
}

export default function ProcessingScreen() {
  const { id, fileName, durationSeconds } = useLocalSearchParams<{ id?: string; fileName?: string; durationSeconds?: string }>();
  const [stage, setStage] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const queryClient = useQueryClient();
  const { showError, showSuccess } = useToast();
  const totalSeconds = useMemo(() => estimateTotalSeconds(Number(durationSeconds ?? 0) || 30), [durationSeconds]);
  const fallbackProgress = Math.min(0.9, elapsed / totalSeconds);

  useEffect(() => {
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!id) return;

    const conversionId = id;
    let cancelled = false;
    async function poll() {
      try {
        const conversion = await apiClient.conversion(conversionId);
        if (cancelled) return;

        if (conversion.status === "queued") setStage(0);
        if (conversion.status === "processing") setStage(conversion.sendStatus === "sending" ? 3 : 2);
        if (conversion.status === "completed") {
          setStage(4);
          await queryClient.invalidateQueries({ queryKey: ["usage"] });
          await queryClient.invalidateQueries({ queryKey: ["conversions"] });
          showSuccess("Voice note sent", "You can play it from your history.");
          setTimeout(() => router.replace({ pathname: "/success", params: { id: conversion.id } }), 700);
          return;
        }
        if (conversion.status === "failed") {
          showError("Conversion failed", conversion.errorMessage ?? "The audio could not be sent. Please try again.");
          router.replace({ pathname: "/(tabs)/history", params: { id: conversion.id } });
        }
      } catch {
        if (!cancelled) setStage((value) => Math.min(value + 1, 3));
      }
    }

    poll();
    const poller = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(poller);
    };
  }, [id, queryClient, showError, showSuccess]);

  useEffect(() => {
    const animator = setInterval(() => setStage((value) => Math.min(value + 1, 3)), 6500);
    return () => clearInterval(animator);
  }, []);

  const remaining = Math.max(3, totalSeconds - elapsed);
  const progress = stage === 4 ? 1 : Math.max(fallbackProgress, (stage + 1) / 6);

  return (
    <Screen>
      <ScreenHeader title="Preparing voice note" subtitle={fileName ?? "Your video is being converted."} />
      <View style={{ flex: 1, justifyContent: "center" }}>
        <Card>
          <View style={{ alignItems: "center", gap: 20 }}>
            <AudioWaveform color={colors.brandDark} size={58} />
            <Text style={{ color: colors.ink, fontSize: 24, fontWeight: "900", textAlign: "center" }}>{stages[stage]}...</Text>
            <ProgressBar value={progress} />
            <Text style={{ color: colors.ink, fontWeight: "800" }}>Estimated delivery in about {remaining} seconds</Text>
            <Text style={{ color: colors.muted, textAlign: "center", lineHeight: 22 }}>Keep AudioDrop open while the converted audio is sent to the user's WhatsApp.</Text>
          </View>
        </Card>
      </View>
    </Screen>
  );
}

import React, { useEffect, useRef, useState } from "react";
import { Audio, type AVPlaybackStatus } from "expo-av";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { CheckCircle2, Clock3, FileAudio, PauseCircle, PlayCircle, Video, XCircle } from "./icons";
import type { ConversionItem, UsageSummary } from "@audio-drop/shared";
import { colors } from "../theme/colors";
import { Badge, Card, ProgressBar } from "./ui";
import { useToast } from "../context/ToastContext";

export function UsageCard({ usage }: { usage?: UsageSummary }) {
  const used = usage?.usedToday ?? 0;
  const limit = usage?.dailyLimit ?? 5;
  const remaining = usage?.remainingToday ?? null;
  return (
    <Card>
      <View style={styles.row}>
        <View>
          <Text style={styles.kicker}>Today's Usage</Text>
          <Text style={styles.metric}>{used} / {usage?.dailyLimit ?? "∞"}</Text>
        </View>
        <Badge tone={remaining === 0 ? "danger" : "success"}>{remaining === null ? "Premium" : `${remaining} left`}</Badge>
      </View>
      <ProgressBar value={usage?.dailyLimit ? used / limit : 1} />
    </Card>
  );
}

export function VoiceCard({ item, onPress }: { item: ConversionItem; onPress?: () => void }) {
  const complete = item.status === "completed";
  const failed = item.status === "failed";
  const Icon = failed ? XCircle : complete ? CheckCircle2 : Clock3;
  const soundRef = useRef<Audio.Sound | null>(null);
  const webAudioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [playbackFinished, setPlaybackFinished] = useState(false);
  const { showError } = useToast();

  useEffect(() => {
    return () => {
      soundRef.current?.unloadAsync().catch(() => undefined);
      soundRef.current = null;
      if (webAudioRef.current) {
        webAudioRef.current.pause();
        webAudioRef.current = null;
      }
    };
  }, [item.id]);

  async function togglePlayback() {
    if (!item.outputAudioUrl) {
      showError("Audio not ready", "The voice note file is not available yet.");
      return;
    }

    if (Platform.OS === "web" && typeof window !== "undefined" && window.Audio) {
      try {
        if (!webAudioRef.current) {
          const audio = new window.Audio(item.outputAudioUrl);
          audio.onended = () => setPlaying(false);
          audio.onerror = () => {
            setPlaying(false);
            showError("Playback failed", "Audio format cannot be played on this browser.");
          };
          webAudioRef.current = audio;
        }
        if (playing) {
          webAudioRef.current.pause();
          setPlaying(false);
        } else {
          await webAudioRef.current.play();
          setPlaying(true);
        }
      } catch {
        setPlaying(false);
        showError("Playback failed", "The voice note could not be played.");
      }
      return;
    }

    try {
      if (playing && soundRef.current) {
        await soundRef.current.pauseAsync();
        setPlaying(false);
        return;
      }

      setLoadingAudio(true);
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });

      if (!soundRef.current) {
        const { sound } = await Audio.Sound.createAsync(
          { uri: item.outputAudioUrl },
          { shouldPlay: true },
          (status: AVPlaybackStatus) => {
            if (!status.isLoaded) return;
            setPlaying(status.isPlaying);
            if (status.didJustFinish) {
              setPlaybackFinished(true);
              soundRef.current?.setPositionAsync(0).catch(() => undefined);
            }
          }
        );
        soundRef.current = sound;
      } else {
        if (playbackFinished) {
          await soundRef.current.setPositionAsync(0);
          setPlaybackFinished(false);
        }
        await soundRef.current.playAsync();
      }

      setPlaying(true);
    } catch {
      setPlaying(false);
      showError("Playback failed", "The voice note could not be played.");
    } finally {
      setLoadingAudio(false);
    }
  }

  return (
    <Pressable onPress={onPress} style={styles.voiceCard}>
      <View style={styles.fileIcon}><FileAudio color={colors.brandDark} size={22} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.fileName} numberOfLines={1}>{item.fileName}</Text>
        <Text style={styles.meta}>{Math.ceil(item.durationSeconds / 60)}m • {new Date(item.createdAt).toLocaleDateString()}</Text>
        <Text style={[styles.meta, { color: complete ? colors.success : failed ? colors.danger : colors.amber }]}>{complete ? "Voice note sent" : failed ? "Failed" : "Processing"}</Text>
      </View>
      {complete && item.outputAudioUrl ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playing ? "Pause voice note" : "Play voice note"}
          disabled={loadingAudio}
          onPress={togglePlayback}
          style={({ pressed }) => [styles.playButton, pressed && { opacity: 0.72 }, loadingAudio && { opacity: 0.55 }]}
        >
          {loadingAudio ? <ActivityIndicator color={colors.white} /> : playing ? <PauseCircle color={colors.white} size={26} /> : <PlayCircle color={colors.white} size={26} />}
        </Pressable>
      ) : (
        <Icon color={failed ? colors.danger : complete ? colors.success : colors.amber} size={22} />
      )}
    </Pressable>
  );
}

export function UploadPrompt({ disabled, onPress }: { disabled?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [pressed && { opacity: 0.85 }]}>
      <Card style={[styles.upload, disabled && { opacity: 0.5 }]}>
        <View style={styles.uploadIcon}><Video color={colors.brandDark} size={32} /></View>
        <Text style={styles.uploadTitle}>Tap to Choose Video</Text>
        <Text style={styles.uploadCopy}>Supports MP4, MOV, WebM, AVI, MKV, 3GP & all formats.</Text>
      </Card>
    </Pressable>
  );
}

import { typography } from "../theme/typography";

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  kicker: { color: colors.muted, fontFamily: typography.subheading, fontWeight: "600", fontSize: 14 },
  metric: { color: colors.ink, fontSize: 38, fontFamily: typography.metric, fontWeight: "700", marginTop: 4 },
  voiceCard: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 16, flexDirection: "row", alignItems: "center", gap: 14 },
  fileIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: "#EAFBF1", alignItems: "center", justifyContent: "center" },
  playButton: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  fileName: { color: colors.ink, fontFamily: typography.heading, fontWeight: "600", fontSize: 17 },
  meta: { color: colors.muted, fontFamily: typography.body, fontSize: 13, marginTop: 4 },
  upload: { alignItems: "center", paddingVertical: 34 },
  uploadIcon: { width: 62, height: 62, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#EAFBF1", marginBottom: 16 },
  uploadTitle: { color: colors.ink, fontFamily: typography.headingBold, fontWeight: "700", fontSize: 24 },
  uploadCopy: { color: colors.muted, textAlign: "center", marginTop: 8, lineHeight: 21, fontFamily: typography.body, fontSize: 14 }
});

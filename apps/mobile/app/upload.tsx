import React, { useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Upload } from "../src/components/icons";
import { apiClient } from "../src/services/api";
import { UploadPrompt } from "../src/components/domain";
import { Button, Card, Screen, ScreenHeader } from "../src/components/ui";
import { isDemoMode } from "../src/config/app";
import { useToast } from "../src/context/ToastContext";
import { colors } from "../src/theme/colors";

interface SelectedVideo {
  uri: string;
  fileName: string;
  durationSeconds: number;
  mimeType: string;
  fileObj?: File;
}

export default function UploadScreen() {
  const [video, setVideo] = useState<SelectedVideo | null>(null);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const queryClient = useQueryClient();
  const { showError, showSuccess } = useToast();

  function triggerFilePicker() {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
        fileInputRef.current.click();
      } else {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "video/*,audio/*,video/mp4,video/quicktime,video/x-m4v,video/3gpp,audio/mp4,audio/x-m4a,audio/mpeg,audio/wav,audio/aac,audio/ogg,.mov,.mp4,.m4v,.webm,.m4a,.mp3,.wav,.aac,.ogg,.opus,.caf,.flac";
        input.onchange = (e: any) => handleFileSelect(e.target?.files?.[0]);
        input.click();
      }
      return;
    }
    pickVideoNative();
  }

  async function handleFileSelect(file?: File) {
    if (!file) return;

    let durationSeconds = 60;
    try {
      const tempUrl = URL.createObjectURL(file);
      const isAudio = file.type?.startsWith("audio/") || /\.(m4a|mp3|wav|aac|ogg|opus|flac|caf)$/i.test(file.name);
      const tempMedia = document.createElement(isAudio ? "audio" : "video");
      tempMedia.preload = "metadata";
      tempMedia.src = tempUrl;

      await new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), 3000);
        tempMedia.onloadedmetadata = () => {
          clearTimeout(timer);
          const dur = Number(tempMedia.duration);
          if (Number.isFinite(dur) && dur > 0) {
            durationSeconds = Math.ceil(dur);
          }
          resolve(null);
        };
        tempMedia.onerror = () => {
          clearTimeout(timer);
          resolve(null);
        };
      });
    } catch {
      // Fallback duration
    }

    if (durationSeconds > 5 * 60) {
      showError("Media file too long", "Free media files must be 5 minutes or less. Upgrade for longer files.");
      return;
    }

    const fallbackName = file.name || "media-upload.mp4";
    const fallbackType = file.type || (/\.(mov|quicktime)$/i.test(fallbackName) ? "video/quicktime" : "video/mp4");

    setVideo({
      uri: URL.createObjectURL(file),
      fileName: fallbackName,
      durationSeconds: Math.max(durationSeconds, 1),
      mimeType: fallbackType,
      fileObj: file
    });
  }

  async function pickVideoNative() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      allowsEditing: false,
      quality: 1
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    const rawDur = asset.duration ?? 0;
    const durationSeconds = rawDur > 0 ? Math.ceil(rawDur / 1000) : 60;
    if (durationSeconds > 5 * 60) {
      showError("Media file too long", "Free media files must be 5 minutes or less. Upgrade for longer files.");
      return;
    }

    const uriPath = (asset.uri || "").split("?")[0];
    const rawExt = uriPath.includes(".") ? uriPath.split(".").pop()?.toLowerCase() ?? "" : "";

    let inferredExt = rawExt;
    let inferredType = asset.mimeType ?? "";

    if (rawExt === "mov" || rawExt === "qt") {
      inferredExt = "mov";
      inferredType = inferredType || "video/quicktime";
    } else if (rawExt === "m4a" || rawExt === "mp4a") {
      inferredExt = "m4a";
      inferredType = inferredType || "audio/m4a";
    } else if (rawExt === "3gp" || rawExt === "3gpp") {
      inferredExt = "3gp";
      inferredType = inferredType || "video/3gpp";
    } else if (rawExt === "webm") {
      inferredExt = "webm";
      inferredType = inferredType || "video/webm";
    } else if (rawExt === "mp3") {
      inferredExt = "mp3";
      inferredType = inferredType || "audio/mpeg";
    } else if (rawExt === "wav") {
      inferredExt = "wav";
      inferredType = inferredType || "audio/wav";
    } else if (rawExt === "aac") {
      inferredExt = "aac";
      inferredType = inferredType || "audio/aac";
    } else {
      inferredExt = rawExt || "mp4";
      inferredType = inferredType || "video/mp4";
    }

    const defaultName = `mobile-media-${Date.now()}.${inferredExt}`;
    const fileName = asset.fileName ? (asset.fileName.includes(".") ? asset.fileName : `${asset.fileName}.${inferredExt}`) : defaultName;

    setVideo({
      uri: asset.uri,
      fileName,
      durationSeconds: Math.max(durationSeconds, 1),
      mimeType: inferredType
    });
  }

  async function convert() {
    if (!video) return;
    await convertVideo(video);
  }

  async function convertVideo(selected: SelectedVideo) {
    setLoading(true);
    try {
      let fileUrl = selected.uri;
      if (selected.uri.startsWith("demo://")) {
        const upload = await apiClient.uploadUrl({ fileName: selected.fileName, contentType: selected.mimeType });
        fileUrl = upload.fileUrl;
      } else {
        const payloadSource = selected.fileObj || selected.uri;
        const uploadRes = await apiClient.uploadVideo(payloadSource, selected.fileName, selected.mimeType);
        fileUrl = uploadRes.fileUrl;
      }
      const conversion = await apiClient.convert({ fileName: selected.fileName, sourceVideoUrl: fileUrl, durationSeconds: selected.durationSeconds });
      await queryClient.invalidateQueries({ queryKey: ["usage"] });
      await queryClient.invalidateQueries({ queryKey: ["conversions"] });
      showSuccess("Conversion started", "We will send the voice note to WhatsApp when it is ready.");
      router.push({
        pathname: "/processing",
        params: {
          id: conversion.id,
          fileName: selected.fileName,
          durationSeconds: String(selected.durationSeconds)
        }
      });
    } catch (error: unknown) {
      const message = typeof error === "object" && error && "response" in error
        ? ((error as { response?: { data?: { message?: string } } }).response?.data?.message ?? "Your daily limit may be reached or WhatsApp is not connected.")
        : "Please try another video.";
      showError("Conversion failed", message);
    } finally {
      setLoading(false);
    }
  }

  async function runDemoConversion() {
    await convertVideo({
      uri: "demo://video",
      fileName: "demo-whatsapp-note.mp4",
      durationSeconds: 74,
      mimeType: "video/mp4"
    });
  }

  return (
    <Screen>
      <ScreenHeader title="Upload video" subtitle="Choose a video and AudioDrop will send the extracted audio as a WhatsApp voice note." />
      
      {Platform.OS === "web" ? (
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*,audio/*,video/mp4,video/quicktime,video/x-m4v,video/3gpp,audio/mp4,audio/x-m4a,audio/mpeg,audio/wav,audio/aac,audio/ogg,.mov,.mp4,.m4v,.webm,.m4a,.mp3,.wav,.aac,.ogg,.opus,.caf,.flac"
          style={{ display: "none" }}
          onChange={(e) => handleFileSelect(e.target?.files?.[0])}
        />
      ) : null}

      <View style={{ flex: 1, justifyContent: "center", gap: 18 }}>
        <UploadPrompt disabled={loading} onPress={triggerFilePicker} />
        {video ? (
          <Card style={{ borderColor: "#10B981", backgroundColor: "#F0FDF4" }}>
            <Text style={{ color: colors.ink, fontWeight: "900", fontSize: 18 }}>Selected: {video.fileName}</Text>
            <Text style={{ color: colors.brandDark, marginTop: 6, fontWeight: "700" }}>{Math.ceil(video.durationSeconds / 60)}m selected • Ready to convert</Text>
          </Card>
        ) : null}
      </View>

      <View style={{ gap: 12 }}>
        {video ? (
          <Button title="Choose Different Video" variant="secondary" onPress={triggerFilePicker} />
        ) : null}
        {isDemoMode ? <Button title="Run Demo Conversion" variant="secondary" disabled={loading} onPress={runDemoConversion} /> : null}
        <Button title="Convert Audio" icon={<Upload color={colors.white} size={20} />} disabled={!video || loading} loading={loading} onPress={convert} />
      </View>
    </Screen>
  );
}

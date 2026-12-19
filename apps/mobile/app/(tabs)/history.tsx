import React from "react";
import { ScrollView, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Trash2 } from "../../src/components/icons";
import { apiClient } from "../../src/services/api";
import { VoiceCard } from "../../src/components/domain";
import { Button, Card, Screen, ScreenHeader } from "../../src/components/ui";
import { useToast } from "../../src/context/ToastContext";
import { colors } from "../../src/theme/colors";
import type { ConversionItem } from "@audio-drop/shared";

export default function HistoryScreen() {
  const queryClient = useQueryClient();
  const history = useQuery({ queryKey: ["conversions"], queryFn: apiClient.conversions });
  const { showError, showSuccess } = useToast();

  async function resend(id: string) {
    try {
      await apiClient.resendVoiceNote(id);
      showSuccess("Voice Note Sent!", "Voice note has been resent to WhatsApp.");
    } catch (err: any) {
      showError("Resend Failed", err?.response?.data?.message || "Could not resend voice note to WhatsApp.");
    }
  }

  async function remove(id: string) {
    await apiClient.deleteConversion(id);
    await queryClient.invalidateQueries({ queryKey: ["conversions"] });
    showSuccess("Voice note removed");
  }

  return (
    <Screen>
      <ScreenHeader title="History" subtitle="Review, play, or resend your converted voice notes." />
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
        {history.data?.map((item: ConversionItem) => (
          <View key={item.id} style={{ gap: 8 }}>
            <VoiceCard item={item} />
            {item.status === "failed" ? <Text style={{ color: colors.danger }}>{item.errorMessage ?? "Conversion failed"}</Text> : null}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Button title="Resend to WhatsApp" variant="secondary" icon={<MessageCircle color={colors.brandDark} size={18} />} onPress={() => resend(item.id)} />
              </View>
              <Button title="Delete" variant="ghost" icon={<Trash2 color={colors.brandDark} size={18} />} onPress={() => remove(item.id).catch(() => showError("Could not delete item"))} />
            </View>
          </View>
        ))}
        {history.data?.length === 0 ? (
          <Card>
            <Text style={{ color: colors.ink, fontWeight: "900", fontSize: 18 }}>No voice notes yet</Text>
            <Text style={{ color: colors.muted, marginTop: 8, lineHeight: 22 }}>Upload a short video to create your first WhatsApp voice note.</Text>
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

import React from "react";
import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "../../src/components/icons";
import { apiClient } from "../../src/services/api";
import { Button, Screen, ScreenHeader } from "../../src/components/ui";
import { UsageCard, VoiceCard } from "../../src/components/domain";
import { useAuth } from "../../src/context/AuthContext";
import { useToast } from "../../src/context/ToastContext";
import { colors } from "../../src/theme/colors";
import type { ConversionItem } from "@audio-drop/shared";

import { typography } from "../../src/theme/typography";

export default function HomeScreen() {
  const { user } = useAuth();
  const usage = useQuery({ queryKey: ["usage"], queryFn: apiClient.usage });
  const history = useQuery({ queryKey: ["conversions"], queryFn: apiClient.conversions });
  const limitReached = usage.data?.remainingToday === 0;
  const { showError } = useToast();

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 20, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
        <ScreenHeader title={`Hello${user?.displayName ? `, ${user.displayName}` : ""}`} subtitle="Convert short videos into WhatsApp-ready voice notes." />
        <UsageCard usage={usage.data} />
        <Button
          title={limitReached ? "Upgrade to Continue" : "Upload Video"}
          icon={<Plus color={colors.white} size={20} />}
          onPress={() => (limitReached ? router.push("/(tabs)/subscription") : router.push("/upload"))}
        />
        <View style={{ gap: 12 }}>
          <Text style={{ color: colors.ink, fontSize: 22, fontFamily: typography.headingBold, fontWeight: "700", letterSpacing: 0.2 }}>Recent Activity</Text>
          {history.data?.slice(0, 4).map((item: ConversionItem) => <VoiceCard key={item.id} item={item} />)}
          {history.data?.length === 0 ? <Text style={{ color: colors.muted, fontFamily: typography.body }}>Your converted voice notes will appear here.</Text> : null}
          {history.error ? <Text style={{ color: colors.danger, fontFamily: typography.body }} onPress={() => showError("Could not load history")}>Could not load recent activity.</Text> : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

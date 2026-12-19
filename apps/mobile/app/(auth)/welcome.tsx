import React from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { MessageCircle, PlayCircle } from "../../src/components/icons";
import { Button, Card, Screen } from "../../src/components/ui";
import { isDemoMode } from "../../src/config/app";
import { colors } from "../../src/theme/colors";

import { typography } from "../../src/theme/typography";

export default function Welcome() {
  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: "center", gap: 26 }}>
        <View style={{ width: 76, height: 76, borderRadius: 26, backgroundColor: "#EAFBF1", alignItems: "center", justifyContent: "center" }}>
          <MessageCircle color={colors.brandDark} size={36} />
        </View>
        <View>
          <Text style={{ fontSize: 44, lineHeight: 48, fontFamily: typography.headingBold, fontWeight: "700", color: colors.ink, letterSpacing: 0.2 }}>Turn Videos Into WhatsApp Voice Notes</Text>
          <Text style={{ fontSize: 16, lineHeight: 24, fontFamily: typography.body, fontWeight: "400", color: colors.muted, marginTop: 16 }}>Upload a short video and instantly send the audio as a WhatsApp voice message.</Text>
        </View>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <PlayCircle color={colors.brandDark} size={28} />
            <Text style={{ flex: 1, color: colors.ink, fontFamily: typography.bodyMedium, fontWeight: "500", lineHeight: 22 }}>Free users get 5 videos daily. Each video can be up to 5 minutes.</Text>
          </View>
        </Card>
      </View>
      <Button title="Start Login" icon={<MessageCircle color={colors.white} size={20} />} onPress={() => router.push("/(auth)/phone")} />
      {isDemoMode ? <Button title="Use Demo Account" variant="secondary" onPress={() => router.push("/(auth)/phone")} /> : null}
    </Screen>
  );
}

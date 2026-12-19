import React from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { MessageCircle } from "../src/components/icons";
import { Button, Card, Screen, ScreenHeader } from "../src/components/ui";
import { colors } from "../src/theme/colors";

export default function ConnectWhatsApp() {
  return (
    <Screen>
      <View style={{ gap: 18 }}>
        <ScreenHeader title="Verify WhatsApp" subtitle="Your WhatsApp number is your login and delivery address for converted voice notes." />
        <Card>
          <View style={{ gap: 14 }}>
            <MessageCircle color={colors.brandDark} size={34} />
            <Text style={{ color: colors.ink, fontSize: 20, fontWeight: "900" }}>Activation message required</Text>
            <Text style={{ color: colors.muted, lineHeight: 23 }}>Open WhatsApp from the next screen and send the generated activation code to our business number without editing it.</Text>
          </View>
        </Card>
      </View>
      <View style={{ marginTop: 20 }}>
        <Button title="Verify Number" icon={<MessageCircle color={colors.white} size={20} />} onPress={() => router.replace("/(auth)/phone")} />
      </View>
    </Screen>
  );
}

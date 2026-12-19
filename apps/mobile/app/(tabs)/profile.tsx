import React from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { LogOut, MessageCircle, ShieldCheck } from "../../src/components/icons";
import { Badge, Button, Card, Screen, ScreenHeader } from "../../src/components/ui";
import { useAuth } from "../../src/context/AuthContext";
import { colors } from "../../src/theme/colors";

export default function ProfileScreen() {
  const { user, signOut } = useAuth();

  async function logout() {
    await signOut();
    router.replace("/(auth)/welcome");
  }

  return (
    <Screen>
      <ScreenHeader title="Profile" subtitle="Manage your WhatsApp identity and account settings." />
      <Card>
        <View style={{ alignItems: "center", gap: 14 }}>
          <View style={{ width: 72, height: 72, borderRadius: 26, backgroundColor: "#EAFBF1", alignItems: "center", justifyContent: "center" }}>
            <MessageCircle color={colors.brandDark} size={34} />
          </View>
          <Text style={{ color: colors.ink, fontSize: 22, fontWeight: "900" }}>{user?.phone}</Text>
          <Badge tone={user?.subscriptionTier === "premium" ? "success" : "neutral"}>{user?.subscriptionTier ?? "free"}</Badge>
        </View>
      </Card>
      <Card>
        <View style={{ gap: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <ShieldCheck color={colors.success} size={22} />
            <Text style={{ color: colors.ink, fontWeight: "800", flex: 1 }}>WhatsApp Status: {user?.whatsappStatus}</Text>
          </View>
          <Button title="Re-verify / Connect WhatsApp Number" variant="secondary" onPress={() => router.push("/(auth)/phone")} />
          <Button title="Manage Subscription" variant="secondary" onPress={() => router.push("/(tabs)/subscription")} />
        </View>
      </Card>
      <View style={{ flex: 1 }} />
      <Button title="Logout" variant="ghost" icon={<LogOut color={colors.brandDark} size={18} />} onPress={logout} />
    </Screen>
  );
}

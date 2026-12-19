import React, { useEffect } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { Button, Screen } from "../src/components/ui";
import { colors } from "../src/theme/colors";
import { typography } from "../src/theme/typography";

export default function NotFoundScreen() {
  useEffect(() => {
    const timer = setTimeout(() => {
      router.replace("/");
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Screen>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 }}>
        <Text style={{ fontSize: 32, fontFamily: typography.headingBold, fontWeight: "700", color: colors.ink }}>Page Not Found</Text>
        <Text style={{ fontSize: 15, fontFamily: typography.body, color: colors.muted, textAlign: "center" }}>
          Redirecting you back to AudioDrop...
        </Text>
        <Button title="Return to Home" onPress={() => router.replace("/")} />
      </View>
    </Screen>
  );
}

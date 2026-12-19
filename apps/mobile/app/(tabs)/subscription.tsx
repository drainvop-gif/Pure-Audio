import React, { useState } from "react";
import { Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { Check } from "../../src/components/icons";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "../../src/services/api";
import { Badge, Button, Card, Screen, ScreenHeader } from "../../src/components/ui";
import { colors } from "../../src/theme/colors";
import { useAuth } from "../../src/context/AuthContext";
import { useToast } from "../../src/context/ToastContext";

function Feature({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Check color={colors.success} size={18} />
      <Text style={{ color: colors.ink, fontWeight: "700" }}>{text}</Text>
    </View>
  );
}

export default function SubscriptionScreen() {
  const { user, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const { showError, showSuccess } = useToast();

  async function subscribe() {
    setLoading(true);
    try {
      const payment = await apiClient.initializePayment();
      await WebBrowser.openBrowserAsync(payment.checkoutUrl);
      await refreshProfile();
      await queryClient.invalidateQueries({ queryKey: ["usage"] });
      showSuccess("Payment started", "Your plan activates after Kora confirms the payment.");
    } catch {
      showError("Payment unavailable", "Please try again in a moment.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Subscription" subtitle="Upgrade when you need more volume, longer videos, and faster processing." />
      <View style={{ gap: 16 }}>
        <Card>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: colors.ink, fontSize: 22, fontWeight: "900" }}>Free</Text>
            {user?.subscriptionTier === "free" ? <Badge>Current</Badge> : null}
          </View>
          <Text style={{ color: colors.ink, fontSize: 34, fontWeight: "900", marginVertical: 14 }}>₦0</Text>
          <View style={{ gap: 10 }}>
            <Feature text="5 videos per day" />
            <Feature text="5 minutes max" />
            <Feature text="Standard processing" />
          </View>
        </Card>
        <Card style={{ borderColor: colors.brand }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: colors.ink, fontSize: 22, fontWeight: "900" }}>Premium</Text>
            <Badge tone="success">Best Value</Badge>
          </View>
          <Text style={{ color: colors.ink, fontSize: 34, fontWeight: "900", marginVertical: 14 }}>₦500 / $1</Text>
          <View style={{ gap: 10 }}>
            <Feature text="Unlimited conversions" />
            <Feature text="Longer videos" />
            <Feature text="Priority processing" />
            <Feature text="History and analytics ready" />
          </View>
        </Card>
      </View>
      <View style={{ flex: 1 }} />
      <Button title="Subscribe with Kora" loading={loading} disabled={loading || user?.subscriptionTier === "premium"} onPress={subscribe} />
    </Screen>
  );
}

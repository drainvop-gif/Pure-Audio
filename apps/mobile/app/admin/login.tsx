import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { apiClient } from "../../src/services/api";
import { saveTokens } from "../../src/services/storage";
import { Button, Card, Input, Screen, ScreenHeader } from "../../src/components/ui";
import { useToast } from "../../src/context/ToastContext";
import { colors } from "../../src/theme/colors";

export default function AdminLoginScreen() {
  const [email, setEmail] = useState("hikefrm@gmail.com");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { showError, showSuccess } = useToast();

  async function handleLogin() {
    if (!email.trim() || !password.trim()) {
      showError("Missing Fields", "Please enter both admin email and password.");
      return;
    }

    setLoading(true);
    try {
      const response = await apiClient.adminLogin(email.trim(), password);
      await saveTokens(response.tokens);
      showSuccess("Admin Authenticated", `Welcome back, ${response.user.phone || email || "Admin"}!`);
      router.replace("/admin");
    } catch (error: any) {
      const msg = error?.response?.data?.message || "Invalid email or password";
      showError("Authentication Failed", msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Admin Portal" subtitle="Secure authentication for system management." showBack />
      <Card style={{ gap: 16, marginTop: 12 }}>
        <Text style={{ color: colors.ink, fontSize: 20, fontWeight: "900" }}>🔑 Admin Sign In</Text>
        <Text style={{ color: colors.muted, lineHeight: 22 }}>
          Log in with your administrator credentials (<Text style={{ fontWeight: "700", color: colors.ink }}>hikefrm@gmail.com</Text>).
        </Text>

        <Input
          label="Admin Email"
          value={email}
          onChangeText={setEmail}
          placeholder="hikefrm@gmail.com"
          keyboardType="email-address"
          autoCapitalize="none"
        />

        <Input
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••••••"
          secureTextEntry
        />

        <Button title="Login to Admin Portal" loading={loading} onPress={handleLogin} />

        <Pressable onPress={() => router.push("/admin/forgot-password")} style={{ marginTop: 8, alignItems: "center" }}>
          <Text style={{ color: colors.brandDark, fontWeight: "800", fontSize: 14 }}>Forgot Admin Password?</Text>
        </Pressable>
      </Card>
    </Screen>
  );
}

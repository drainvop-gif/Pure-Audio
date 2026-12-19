import React, { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { apiClient } from "../../src/services/api";
import { Button, Card, Input, Screen, ScreenHeader } from "../../src/components/ui";
import { useToast } from "../../src/context/ToastContext";
import { colors } from "../../src/theme/colors";

export default function AdminForgotPasswordScreen() {
  const [step, setStep] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState("hikefrm@gmail.com");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { showError, showSuccess } = useToast();

  async function handleRequestCode() {
    if (!email.trim()) {
      showError("Missing Email", "Please enter your admin email.");
      return;
    }

    setLoading(true);
    try {
      const response = await apiClient.adminForgotPassword(email.trim());
      showSuccess("Code Sent", response.message);
      if (response.devResetCode) {
        setCode(response.devResetCode);
      }
      setStep("reset");
    } catch (error: any) {
      showError("Request Failed", error?.response?.data?.message || "Could not request password reset.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword() {
    if (!code.trim() || !newPassword.trim()) {
      showError("Missing Fields", "Please enter both the reset code and your new password.");
      return;
    }

    setLoading(true);
    try {
      const response = await apiClient.adminResetPassword({
        email: email.trim(),
        code: code.trim(),
        newPassword: newPassword.trim()
      });
      showSuccess("Password Reset", response.message);
      router.replace("/admin/login");
    } catch (error: any) {
      showError("Reset Failed", error?.response?.data?.message || "Could not reset password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Reset Admin Password" subtitle="Recover access to your hikefrm@gmail.com account." showBack />
      {step === "request" ? (
        <Card style={{ gap: 16, marginTop: 12 }}>
          <Text style={{ color: colors.ink, fontSize: 20, fontWeight: "900" }}>📩 Request Reset Code</Text>
          <Text style={{ color: colors.muted, lineHeight: 22 }}>
            Enter your registered admin email address (<Text style={{ fontWeight: "700", color: colors.ink }}>hikefrm@gmail.com</Text>) to receive a verification reset code.
          </Text>

          <Input
            label="Admin Email"
            value={email}
            onChangeText={setEmail}
            placeholder="hikefrm@gmail.com"
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <Button title="Send Reset Code" loading={loading} onPress={handleRequestCode} />
        </Card>
      ) : (
        <Card style={{ gap: 16, marginTop: 12 }}>
          <Text style={{ color: colors.ink, fontSize: 20, fontWeight: "900" }}>🔒 Set New Password</Text>
          <Text style={{ color: colors.muted, lineHeight: 22 }}>
            Enter the 6-digit verification code and your new admin password.
          </Text>

          <Input
            label="6-Digit Reset Code"
            value={code}
            onChangeText={setCode}
            placeholder="123456"
            keyboardType="number-pad"
            maxLength={6}
          />

          <Input
            label="New Password"
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="••••••••••••"
            secureTextEntry
          />

          <Button title="Update Admin Password" loading={loading} onPress={handleResetPassword} />
        </Card>
      )}
    </Screen>
  );
}

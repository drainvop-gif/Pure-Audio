import React, { useState } from "react";
import { Linking, Text, View } from "react-native";
import { router } from "expo-router";
import { apiClient } from "../../src/services/api";
import { Button, Card, Screen, ScreenHeader } from "../../src/components/ui";
import { Country, CountryPhoneInput, WORLD_COUNTRIES } from "../../src/components/CountryPhoneInput";
import { demoPhone, isDemoMode } from "../../src/config/app";
import { useToast } from "../../src/context/ToastContext";
import { colors } from "../../src/theme/colors";

export default function PhoneScreen() {
  const [loading, setLoading] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState<Country>(WORLD_COUNTRIES[0]); // Nigeria +234
  const [phoneDigits, setPhoneDigits] = useState(isDemoMode ? demoPhone.replace("+234", "") : "");
  const { showError, showSuccess } = useToast();

  async function openUniversalWhatsApp(message: string, webUrl: string) {
    let adminPhone = "2348145252265";
    if (webUrl && webUrl.includes("wa.me/")) {
      const extracted = webUrl.split("wa.me/")[1]?.split("?")[0]?.replace(/\D/g, "");
      if (extracted) adminPhone = extracted;
    }

    const textParam = encodeURIComponent(message);
    const nativeAppUrl = `whatsapp://send?phone=${adminPhone}&text=${textParam}`;
    const apiWebUrl = `https://api.whatsapp.com/send?phone=${adminPhone}&text=${textParam}`;
    const targetWebUrl = webUrl || `https://wa.me/${adminPhone}?text=${textParam}`;

    try {
      const canOpen = await Linking.canOpenURL(nativeAppUrl);
      if (canOpen) {
        await Linking.openURL(nativeAppUrl);
        return;
      }
    } catch {
      // Ignore fallback check
    }

    try {
      await Linking.openURL(nativeAppUrl);
    } catch {
      try {
        await Linking.openURL(apiWebUrl);
      } catch {
        await Linking.openURL(targetWebUrl);
      }
    }
  }

  async function submit() {
    if (!phoneDigits.trim() || phoneDigits.trim().length < 7) {
      showError("Invalid Phone Number", "Please enter your valid phone number.");
      return;
    }

    setLoading(true);
    try {
      const targetPhone = `${selectedCountry.dialCode}${phoneDigits.trim()}`;
      const response = await apiClient.startWhatsAppActivation(targetPhone);
      await openUniversalWhatsApp(response.message, response.whatsappUrl);
      showSuccess("WhatsApp Opened", `Pre-filled message ready for ${targetPhone}.`);
      router.push({
        pathname: "/(auth)/otp",
        params: {
          phone: targetPhone,
          activationId: response.activationId,
          activationMessage: response.message,
          whatsappUrl: response.whatsappUrl
        }
      });
    } catch (error: any) {
      showError("Could not open WhatsApp", error?.response?.data?.message || "Check network connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <View style={{ gap: 18 }}>
        <ScreenHeader title="WhatsApp Sign In" subtitle="Select your country code and enter your WhatsApp phone number." />
        
        <Card style={{ gap: 14 }}>
          <Text style={{ color: colors.ink, fontSize: 18, fontWeight: "900" }}>📱 International WhatsApp Auth</Text>
          <Text style={{ color: colors.muted, lineHeight: 22 }}>
            Your country code is automatically selected. Tap the flag pill to search and select any world country in real time.
          </Text>

          <CountryPhoneInput
            label="WhatsApp Number"
            phoneNumber={phoneDigits}
            onChangePhoneNumber={setPhoneDigits}
            selectedCountry={selectedCountry}
            onSelectCountry={setSelectedCountry}
          />
        </Card>
      </View>

      <View style={{ gap: 12, marginTop: 28 }}>
        <Button title="Continue to WhatsApp Verification" loading={loading} disabled={loading} onPress={submit} />
      </View>
    </Screen>
  );
}

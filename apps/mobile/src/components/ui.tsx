import React from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
  type PressableProps,
  type TextInputProps
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";

import { ScrollView } from "react-native";

export function Screen({ children, scrollable = true }: { children: React.ReactNode; scrollable?: boolean }) {
  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
        <View style={{ flex: 1 }}>
          {scrollable ? (
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          ) : (
            <View style={styles.screen}>{children}</View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({ title, variant = "primary", loading, icon, ...props }: PressableProps & { title: string; variant?: "primary" | "secondary" | "ghost" | "danger"; loading?: boolean; icon?: React.ReactNode }) {
  return (
    <Pressable {...props} style={({ pressed }) => [styles.button, styles[variant], pressed && styles.pressed, props.disabled && styles.disabled]}>
      {loading ? <ActivityIndicator color={variant === "primary" || variant === "danger" ? colors.white : colors.brand} /> : icon}
      <Text style={[styles.buttonText, variant !== "primary" && variant !== "danger" && styles.secondaryText]}>{title}</Text>
    </Pressable>
  );
}

export function Input(props: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput {...props} placeholderTextColor={colors.faint} style={styles.input} />
    </View>
  );
}

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "success" | "warning" | "danger" }) {
  return <Text style={[styles.badge, styles[`badge_${tone}`]]}>{children}</Text>;
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(value, 1)) * 100}%` }]} />
    </View>
  );
}

import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

export function ScreenHeader({ title, subtitle, showBack, onBack }: { title: string; subtitle?: string; showBack?: boolean; onBack?: () => void }) {
  const canGoBack = showBack ?? (typeof router.canGoBack === "function" ? router.canGoBack() : true);
  const handleBack = onBack ?? (() => (typeof router.canGoBack === "function" && router.canGoBack() ? router.back() : router.replace("/(tabs)")));

  return (
    <View style={styles.header}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        {canGoBack ? (
          <Pressable
            onPress={handleBack}
            hitSlop={12}
            style={({ pressed }) => [
              {
                width: 42,
                height: 42,
                borderRadius: 21,
                backgroundColor: "#F3F4F6",
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: colors.border
              },
              pressed && { opacity: 0.7, backgroundColor: "#E5E7EB" }
            ]}
          >
            <Ionicons name="arrow-back" size={22} color={colors.ink} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
    </View>
  );
}

import { typography } from "../theme/typography";

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.white },
  keyboardView: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white, padding: 24, gap: 20 },
  scrollContent: { flexGrow: 1, backgroundColor: colors.white, padding: 24, gap: 20, justifyContent: "space-between" },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.border },
  button: { minHeight: 56, borderRadius: 18, paddingHorizontal: 20, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10 },
  primary: { backgroundColor: colors.brand },
  secondary: { backgroundColor: "#EAFBF1" },
  ghost: { backgroundColor: "transparent" },
  danger: { backgroundColor: "#DC2626" },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.45 },
  buttonText: { color: colors.white, fontFamily: typography.button, fontWeight: "600", fontSize: 18, letterSpacing: 0.3 },
  secondaryText: { color: colors.brandDark },
  field: { gap: 8 },
  label: { color: colors.ink, fontFamily: typography.subheading, fontWeight: "600", fontSize: 15 },
  input: { minHeight: 56, borderRadius: 16, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, color: colors.ink, backgroundColor: colors.white, fontFamily: typography.body, fontSize: 16 },
  badge: { alignSelf: "flex-start", borderRadius: 999, overflow: "hidden", paddingHorizontal: 12, paddingVertical: 5, fontFamily: typography.badge, fontWeight: "600", fontSize: 13, letterSpacing: 0.3 },
  badge_neutral: { backgroundColor: "#EEF2F7", color: colors.muted },
  badge_success: { backgroundColor: "#DCFCE7", color: colors.success },
  badge_warning: { backgroundColor: "#FEF3C7", color: colors.amber },
  badge_danger: { backgroundColor: "#FEE2E2", color: colors.danger },
  progressTrack: { height: 10, borderRadius: 999, backgroundColor: "#E5E7EB", overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 999, backgroundColor: colors.brand },
  header: { gap: 8 },
  title: { fontSize: 32, lineHeight: 36, color: colors.ink, fontFamily: typography.headingBold, fontWeight: "700", letterSpacing: 0.2 },
  subtitle: { fontSize: 15, lineHeight: 22, color: colors.muted, fontFamily: typography.body, fontWeight: "400" }
});

import React, { useEffect } from "react";
import { StyleSheet, Text, View, Platform } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming
} from "react-native-reanimated";
import { AudioWaveform, MessageCircle } from "./icons";
import { colors } from "../theme/colors";
import { typography } from "../theme/typography";

export function AnimatedSplash() {
  const pulse = useSharedValue(0);
  const rise = useSharedValue(0);
  const wave = useSharedValue(0);

  useEffect(() => {
    if (Platform.OS !== "web") {
      pulse.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }), -1, true);
      rise.value = withTiming(1, { duration: 760, easing: Easing.out(Easing.cubic) });
      wave.value = withDelay(220, withRepeat(withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }), -1, true));
    }
  }, [pulse, rise, wave]);

  const markStyle = useAnimatedStyle(() => {
    if (Platform.OS === "web") return { opacity: 1 };
    return {
      transform: [
        { translateY: interpolate(rise.value, [0, 1], [18, 0]) },
        { scale: interpolate(pulse.value, [0, 1], [0.96, 1.04]) }
      ],
      opacity: rise.value
    };
  });

  const contentStyle = useAnimatedStyle(() => {
    if (Platform.OS === "web") return { opacity: 1 };
    return {
      opacity: rise.value,
      transform: [{ translateY: interpolate(rise.value, [0, 1], [16, 0]) }]
    };
  });

  const waveStyle = useAnimatedStyle(() => {
    if (Platform.OS === "web") return { width: "100%", opacity: 1 };
    return {
      transform: [{ scaleX: interpolate(wave.value, [0, 1], [0.25, 1]) }],
      opacity: interpolate(wave.value, [0, 0.5, 1], [0.4, 1, 0.55])
    };
  });

  return (
    <LinearGradient colors={["#FFFFFF", "#F4FBF7"]} style={styles.screen}>
      <View style={styles.center}>
        <Animated.View style={[styles.mark, markStyle]}>
          <MessageCircle color={colors.white} size={40} />
          <View style={styles.audioBadge}>
            <AudioWaveform color={colors.brandDark} size={18} />
          </View>
        </Animated.View>
        <Animated.View style={[styles.copy, contentStyle]}>
          <Text style={styles.name}>AudioDrop</Text>
          <Text style={styles.tagline}>WhatsApp voice notes from video, cleanly.</Text>
        </Animated.View>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, waveStyle]} />
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  center: { alignItems: "center", width: "100%", gap: 22 },
  mark: {
    width: 96,
    height: 96,
    borderRadius: 30,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.brandDark,
    shadowOpacity: 0.18,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8
  },
  audioBadge: {
    position: "absolute",
    right: -8,
    bottom: -8,
    width: 38,
    height: 38,
    borderRadius: 15,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border
  },
  copy: { alignItems: "center", gap: 8 },
  name: { color: colors.ink, fontSize: 36, lineHeight: 42, fontFamily: typography.headingBold, fontWeight: "700", letterSpacing: 0.3 },
  tagline: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: "center", fontFamily: typography.body, fontWeight: "400" },
  track: { width: 160, height: 5, borderRadius: 999, backgroundColor: "#DCFCE7", overflow: "hidden", marginTop: 4 },
  fill: { width: "100%", height: "100%", borderRadius: 999, backgroundColor: colors.brand }
});

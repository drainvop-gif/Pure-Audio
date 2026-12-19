import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CheckCircle2, InformationCircle, XCircle } from "../components/icons";
import { colors } from "../theme/colors";

type ToastType = "success" | "error" | "info";

interface ToastMessage {
  id: string;
  title: string;
  message?: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (title: string, message?: string, type?: ToastType) => void;
  showSuccess: (title: string, message?: string) => void;
  showError: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();

  const hideToast = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    progressAnim.stopAnimation();
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 160,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    }).start(({ finished }) => {
      if (finished) setToast(null);
    });
  }, [fadeAnim, progressAnim]);

  const showToast = useCallback(
    (title: string, message?: string, type: ToastType = "info") => {
      const id = String(Date.now());
      const duration = type === "error" ? 4400 : 3200;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      fadeAnim.stopAnimation();
      progressAnim.stopAnimation();
      fadeAnim.setValue(0);
      progressAnim.setValue(1);
      setToast({ id, title, message, type });
      Animated.parallel([
        Animated.spring(fadeAnim, {
          toValue: 1,
          damping: 18,
          stiffness: 210,
          mass: 0.75,
          useNativeDriver: true
        }),
        Animated.timing(progressAnim, {
          toValue: 0,
          duration,
          easing: Easing.linear,
          useNativeDriver: false
        })
      ]).start();

      timeoutRef.current = setTimeout(() => {
        hideToast();
      }, duration);
    },
    [fadeAnim, hideToast, progressAnim]
  );

  const showSuccess = useCallback((title: string, message?: string) => showToast(title, message, "success"), [showToast]);
  const showError = useCallback((title: string, message?: string) => showToast(title, message, "error"), [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, showSuccess, showError }}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.toastLayer,
            { top: Math.max(insets.top + 10, 18) },
            {
              opacity: fadeAnim,
              transform: [
                { translateY: fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) },
                { scale: fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }
              ]
            }
          ]}
        >
          <Pressable
            onPress={hideToast}
            style={[
              styles.toastContainer,
              toast.type === "success" && styles.successBanner,
              toast.type === "error" && styles.errorBanner,
              toast.type === "info" && styles.infoBanner
            ]}
          >
            <View style={styles.toastContent}>
              <View style={[
                styles.iconWrap,
                toast.type === "success" && styles.successIcon,
                toast.type === "error" && styles.errorIcon,
                toast.type === "info" && styles.infoIcon
              ]}>
                {toast.type === "success" ? <CheckCircle2 color={colors.success} size={22} /> : null}
                {toast.type === "error" ? <XCircle color={colors.danger} size={22} /> : null}
                {toast.type === "info" ? <InformationCircle color={colors.brandDark} size={22} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.toastTitle}>{toast.title}</Text>
                {toast.message ? <Text style={styles.toastMessage}>{toast.message}</Text> : null}
              </View>
            </View>
            <View style={styles.progressTrack}>
              <Animated.View
                style={[
                  styles.progressFill,
                  toast.type === "success" && styles.successProgress,
                  toast.type === "error" && styles.errorProgress,
                  toast.type === "info" && styles.infoProgress,
                  {
                    width: progressAnim.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] })
                  }
                ]}
              />
            </View>
          </Pressable>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within ToastProvider");
  return context;
}

const styles = StyleSheet.create({
  toastLayer: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 9999,
    alignItems: "center",
    paddingHorizontal: 16
  },
  toastContainer: {
    width: "100%",
    maxWidth: 420,
    zIndex: 9999,
    borderRadius: 16,
    padding: 14,
    paddingBottom: 12,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
    elevation: 10,
    overflow: "hidden"
  },
  successBanner: {
    backgroundColor: "#F0FDF4",
    borderColor: "#BBF7D0"
  },
  errorBanner: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA"
  },
  infoBanner: {
    backgroundColor: "#F0F9FF",
    borderColor: "#BAE6FD"
  },
  toastContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center"
  },
  successIcon: { backgroundColor: "#DCFCE7" },
  errorIcon: { backgroundColor: "#FEE2E2" },
  infoIcon: { backgroundColor: "#DFF7EA" },
  toastTitle: {
    color: colors.ink,
    fontWeight: "900",
    fontSize: 16
  },
  toastMessage: {
    color: colors.muted,
    marginTop: 2,
    fontSize: 14,
    lineHeight: 19
  },
  progressTrack: {
    height: 3,
    marginTop: 12,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: "rgba(17, 24, 39, 0.08)"
  },
  progressFill: {
    height: "100%",
    borderRadius: 999
  },
  successProgress: { backgroundColor: colors.success },
  errorProgress: { backgroundColor: colors.danger },
  infoProgress: { backgroundColor: colors.brandDark }
});

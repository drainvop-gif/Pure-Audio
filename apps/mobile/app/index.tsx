import React, { useEffect, useState } from "react";
import { router } from "expo-router";
import { useAuth } from "../src/context/AuthContext";
import { AnimatedSplash } from "../src/components/Splash";

export default function Index() {
  const { user, loading } = useAuth();
  const [minimumSplashDone, setMinimumSplashDone] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setMinimumSplashDone(true), 800);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (loading || !minimumSplashDone) return;
    if (!user) {
      router.replace("/(auth)/welcome");
    } else {
      router.replace("/(tabs)");
    }
  }, [loading, minimumSplashDone, user]);

  return <AnimatedSplash />;
}

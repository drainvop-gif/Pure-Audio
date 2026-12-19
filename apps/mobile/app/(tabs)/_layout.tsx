import React from "react";
import { Tabs } from "expo-router";
import { Clock3, CreditCard, Home, User } from "../../src/components/icons";
import { colors } from "../../src/theme/colors";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandDark,
        tabBarInactiveTintColor: colors.faint,
        tabBarStyle: { height: 68, paddingBottom: 10, paddingTop: 8, borderTopColor: colors.border }
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: ({ color }) => <Home color={color} size={22} /> }} />
      <Tabs.Screen name="history" options={{ title: "History", tabBarIcon: ({ color }) => <Clock3 color={color} size={22} /> }} />
      <Tabs.Screen name="subscription" options={{ title: "Plan", tabBarIcon: ({ color }) => <CreditCard color={color} size={22} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ color }) => <User color={color} size={22} /> }} />
    </Tabs>
  );
}

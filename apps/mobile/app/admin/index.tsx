import React, { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { apiClient } from "../../src/services/api";
import { clearTokens } from "../../src/services/storage";
import { Badge, Button, Card, Input, Screen, ScreenHeader } from "../../src/components/ui";
import { useToast } from "../../src/context/ToastContext";
import { colors } from "../../src/theme/colors";

type AdminTab = "stats" | "limits" | "gateways" | "transactions";

export default function AdminDashboardScreen() {
  const [activeTab, setActiveTab] = useState<AdminTab>("stats");
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const { showError, showSuccess } = useToast();

  // Data States
  const [stats, setStats] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);

  // Limit Form Inputs
  const [freeDailyLimit, setFreeDailyLimit] = useState("5");
  const [freeMaxDurationMins, setFreeMaxDurationMins] = useState("5");
  const [freeMaxFileSizeMB, setFreeMaxFileSizeMB] = useState("100");
  const [proMaxDurationMins, setProMaxDurationMins] = useState("120");
  const [proMaxFileSizeMB, setProMaxFileSizeMB] = useState("500");

  // Gateway Key Form Inputs (Korapay Gateway)
  const [koraPublic, setKoraPublic] = useState("");
  const [koraSecret, setKoraSecret] = useState("");
  const [koraWebhookSecret, setKoraWebhookSecret] = useState("");
  const [koraWebhookUrl, setKoraWebhookUrl] = useState("https://api.audiodrop.cloud/payments/webhook");
  const [koraCallbackUrl, setKoraCallbackUrl] = useState("pureaudio://payments/callback");

  async function loadAdminData() {
    setLoading(true);
    try {
      const [statsData, configData, txData] = await Promise.all([
        apiClient.adminGetStats().catch(() => null),
        apiClient.adminGetConfig().catch(() => null),
        apiClient.adminGetTransactions().catch(() => ({ transactions: [] }))
      ]);

      if (statsData) setStats(statsData);
      if (configData) {
        setConfig(configData);
        setFreeDailyLimit(String(configData.freeDailyLimit ?? 5));
        setFreeMaxDurationMins(String(Math.round((configData.freeMaxDurationSeconds ?? 300) / 60)));
        setFreeMaxFileSizeMB(String(Math.round((configData.freeMaxFileSizeBytes ?? 104857600) / (1024 * 1024))));
        setProMaxDurationMins(String(Math.round((configData.proMaxDurationSeconds ?? 7200) / 60)));
        setProMaxFileSizeMB(String(Math.round((configData.proMaxFileSizeBytes ?? 524288000) / (1024 * 1024))));

        const g = configData.paymentGateways || {};
        setKoraPublic(g.kora?.publicKey || "");
        setKoraSecret(g.kora?.secretKey || "");
        setKoraWebhookSecret(g.kora?.webhookSecret || "");
        setKoraWebhookUrl(g.kora?.webhookUrl || "https://api.audiodrop.cloud/payments/webhook");
        setKoraCallbackUrl(g.kora?.callbackUrl || "pureaudio://payments/callback");
      }
      if (txData?.transactions) setTransactions(txData.transactions);
    } catch (err: any) {
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        showError("Session Expired", "Please log in with admin credentials.");
        router.replace("/admin/login");
      } else {
        showError("Loading Error", "Could not fetch admin management data.");
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAdminData();
  }, []);

  async function saveLimits() {
    setSavingConfig(true);
    try {
      const payload = {
        freeDailyLimit: parseInt(freeDailyLimit, 10) || 5,
        freeMaxDurationSeconds: (parseInt(freeMaxDurationMins, 10) || 5) * 60,
        freeMaxFileSizeBytes: (parseInt(freeMaxFileSizeMB, 10) || 100) * 1024 * 1024,
        proMaxDurationSeconds: (parseInt(proMaxDurationMins, 10) || 120) * 60,
        proMaxFileSizeBytes: (parseInt(proMaxFileSizeMB, 10) || 500) * 1024 * 1024
      };

      const res = await apiClient.adminUpdateConfig(payload);
      showSuccess("Limits Saved", res.message);
      if (res.config) setConfig(res.config);
    } catch (err: any) {
      showError("Save Failed", err?.response?.data?.message || "Could not save limit settings.");
    } finally {
      setSavingConfig(false);
    }
  }

  async function saveGateways() {
    setSavingConfig(true);
    try {
      const payload = {
        paymentGateways: {
          kora: {
            publicKey: koraPublic.trim(),
            secretKey: koraSecret.trim(),
            webhookSecret: koraWebhookSecret.trim(),
            webhookUrl: koraWebhookUrl.trim(),
            callbackUrl: koraCallbackUrl.trim()
          }
        }
      };

      const res = await apiClient.adminUpdateConfig(payload);
      showSuccess("Korapay Gateway Saved", res.message);
      if (res.config) setConfig(res.config);
    } catch (err: any) {
      showError("Save Failed", err?.response?.data?.message || "Could not save Korapay gateway settings.");
    } finally {
      setSavingConfig(false);
    }
  }

  const [purgingStorage, setPurgingStorage] = useState(false);

  async function handlePurgeStorage() {
    setPurgingStorage(true);
    try {
      const res = await apiClient.adminPurgeStorage();
      showSuccess("Storage Purged", res.message || "All stored videos and audio files deleted.");
      await loadAdminData();
    } catch (err: any) {
      showError("Purge Error", err?.response?.data?.message || "Failed to purge server storage.");
    } finally {
      setPurgingStorage(false);
    }
  }

  async function handleLogout() {
    await clearTokens();
    showSuccess("Logged Out", "Admin session ended.");
    router.replace("/admin/login");
  }

  if (loading) {
    return (
      <Screen>
        <ScreenHeader title="Admin Dashboard" subtitle="Loading system controls..." showBack />
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", minHeight: 300 }}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={{ color: colors.muted, marginTop: 12, fontWeight: "700" }}>Connecting to Admin Services...</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Admin Control Center" subtitle="hikefrm@gmail.com • System & Gateway Management" showBack />

      {/* Navigation Tabs */}
      <View style={{ flexDirection: "row", backgroundColor: "#F3F4F6", borderRadius: 14, padding: 4, gap: 4 }}>
        {[
          { key: "stats", label: "📊 Overview" },
          { key: "limits", label: "⚙️ Limits" },
          { key: "gateways", label: "💳 Gateways" },
          { key: "transactions", label: "🧾 Ledger" }
        ].map((tab) => (
          <Pressable
            key={tab.key}
            onPress={() => setActiveTab(tab.key as AdminTab)}
            style={{
              flex: 1,
              paddingVertical: 10,
              borderRadius: 10,
              alignItems: "center",
              backgroundColor: activeTab === tab.key ? colors.white : "transparent"
            }}
          >
            <Text style={{ color: activeTab === tab.key ? colors.ink : colors.muted, fontWeight: "800", fontSize: 13 }}>
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Tab 1: System Overview & Stats */}
      {activeTab === "stats" && (
        <View style={{ gap: 16 }}>
          <Card style={{ gap: 12 }}>
            <Text style={{ color: colors.muted, fontWeight: "800", fontSize: 13 }}>SYSTEM METRICS</Text>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1, backgroundColor: colors.white, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border }}>
                <Text style={{ color: colors.muted, fontSize: 13 }}>Total Users</Text>
                <Text style={{ color: colors.ink, fontSize: 28, fontWeight: "900", marginTop: 4 }}>{stats?.totalUsers ?? 0}</Text>
              </View>
              <View style={{ flex: 1, backgroundColor: colors.white, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border }}>
                <Text style={{ color: colors.muted, fontSize: 13 }}>Conversions</Text>
                <Text style={{ color: colors.ink, fontSize: 28, fontWeight: "900", marginTop: 4 }}>{stats?.totalConversions ?? 0}</Text>
              </View>
            </View>

            <View style={{ flex: 1, backgroundColor: colors.white, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border }}>
              <Text style={{ color: colors.muted, fontSize: 13 }}>Total Revenue (NGN)</Text>
              <Text style={{ color: colors.brandDark, fontSize: 30, fontWeight: "900", marginTop: 4 }}>
                ₦{(stats?.totalRevenueNGN ?? 0).toLocaleString()}
              </Text>
            </View>
          </Card>

          <Card style={{ gap: 12 }}>
            <Text style={{ color: colors.ink, fontSize: 18, fontWeight: "900" }}>🤖 Admin WhatsApp Status</Text>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ color: colors.muted, fontWeight: "700" }}>Status: {stats?.whatsapp?.status ?? "unknown"}</Text>
              <Badge tone={stats?.whatsapp?.status === "ready" ? "success" : "warning"}>
                {stats?.whatsapp?.status ?? "unknown"}
              </Badge>
            </View>

            {stats?.whatsapp?.pairedPhone ? (
              <Text style={{ color: colors.brandDark, fontWeight: "800" }}>
                Paired Admin Phone: +{stats.whatsapp.pairedPhone}
              </Text>
            ) : null}

            <Button
              title="Pair WhatsApp QR Code"
              variant="secondary"
              onPress={() => Linking.openURL("https://api.audiodrop.cloud/whatsapp/qr")}
            />
          </Card>
        </View>
      )}

      {/* Tab 2: System Upload & Duration Limits */}
      {activeTab === "limits" && (
        <View style={{ gap: 16 }}>
          <Card style={{ gap: 16 }}>
            <Text style={{ color: colors.ink, fontSize: 18, fontWeight: "900" }}>⚙️ Conversion & Upload Limits</Text>
            <Text style={{ color: colors.muted, lineHeight: 20 }}>
              Configure daily conversion quotas, maximum video lengths, and file size limits for Free and Pro tiers.
            </Text>

            <Input
              label="Free Tier Daily Conversion Limit (videos/day)"
              value={freeDailyLimit}
              onChangeText={setFreeDailyLimit}
              keyboardType="number-pad"
            />

            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Input
                  label="Free Max Length (Mins)"
                  value={freeMaxDurationMins}
                  onChangeText={setFreeMaxDurationMins}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Input
                  label="Free Max Size (MB)"
                  value={freeMaxFileSizeMB}
                  onChangeText={setFreeMaxFileSizeMB}
                  keyboardType="number-pad"
                />
              </View>
            </View>

            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Input
                  label="Pro Max Length (Mins)"
                  value={proMaxDurationMins}
                  onChangeText={setProMaxDurationMins}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Input
                  label="Pro Max Size (MB)"
                  value={proMaxFileSizeMB}
                  onChangeText={setProMaxFileSizeMB}
                  keyboardType="number-pad"
                />
              </View>
            </View>

            <Button title="Save System Limits" loading={savingConfig} onPress={saveLimits} />
          </Card>

          <Card style={{ gap: 12, backgroundColor: "#FFF5F5", borderWidth: 1, borderColor: "#FED7D7" }}>
            <Text style={{ color: "#E53E3E", fontSize: 18, fontWeight: "900" }}>🗑️ One-Button Storage Purge</Text>
            <Text style={{ color: colors.ink, fontSize: 14, lineHeight: 20 }}>
              Manually purge all stored videos and converted voice notes on server at any time with one click.
            </Text>
            <Button
              title="Purge All Converted Files Now"
              variant="danger"
              loading={purgingStorage}
              onPress={handlePurgeStorage}
            />
          </Card>
        </View>
      )}

      {/* Tab 3: Korapay Payment Gateway API Keys */}
      {activeTab === "gateways" && (
        <Card style={{ gap: 16 }}>
          <Text style={{ color: colors.ink, fontSize: 18, fontWeight: "900" }}>💳 Korapay Payment Gateway</Text>
          <Text style={{ color: colors.muted, lineHeight: 20 }}>
            Configure live and test API keys for Korapay checkout and webhook verification.
          </Text>

          <Text style={{ color: colors.ink, fontWeight: "800", marginTop: 4 }}>📌 Korapay Merchant API Keys & Webhook URL</Text>
          <Input label="Korapay Public Key" value={koraPublic} onChangeText={setKoraPublic} placeholder="pk_live_... or pk_test_..." />
          <Input label="Korapay Secret Key" value={koraSecret} onChangeText={setKoraSecret} placeholder="sk_live_... or sk_test_..." secureTextEntry />
          <Input label="Korapay Webhook Signing Secret" value={koraWebhookSecret} onChangeText={setKoraWebhookSecret} placeholder="Signature verification secret" secureTextEntry />
          <Input label="Korapay Webhook Notification URL" value={koraWebhookUrl} onChangeText={setKoraWebhookUrl} placeholder="https://api.audiodrop.cloud/payments/webhook or webhook catcher link" />
          <Input label="Redirect Callback URL" value={koraCallbackUrl} onChangeText={setKoraCallbackUrl} placeholder="pureaudio://payments/callback" />

          <Button title="Save Korapay Settings" loading={savingConfig} onPress={saveGateways} />
        </Card>
      )}

      {/* Tab 4: Transaction Ledger */}
      {activeTab === "transactions" && (
        <Card style={{ gap: 14 }}>
          <Text style={{ color: colors.ink, fontSize: 18, fontWeight: "900" }}>🧾 Customer Transactions</Text>
          {transactions.length === 0 ? (
            <Text style={{ color: colors.muted, textAlign: "center", marginVertical: 20 }}>No customer payments recorded yet.</Text>
          ) : (
            transactions.map((tx) => (
              <View key={tx.id} style={{ backgroundColor: colors.white, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, gap: 6 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ color: colors.ink, fontWeight: "800" }}>{tx.user?.phone || tx.user?.email || "Customer"}</Text>
                  <Badge tone={tx.status === "success" ? "success" : tx.status === "failed" ? "danger" : "warning"}>
                    {tx.status}
                  </Badge>
                </View>
                <Text style={{ color: colors.brandDark, fontSize: 18, fontWeight: "900" }}>
                  ₦{(tx.amount / 100).toLocaleString()} {tx.currency}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>Ref: {tx.reference} • Provider: {tx.provider}</Text>
              </View>
            ))
          )}
        </Card>
      )}

      <View style={{ marginTop: 20, marginBottom: 30 }}>
        <Button title="Log Out Admin" variant="ghost" onPress={handleLogout} />
      </View>
    </Screen>
  );
}

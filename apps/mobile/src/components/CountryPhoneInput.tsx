import React, { useEffect, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { colors } from "../theme/colors";

export interface Country {
  name: string;
  flag: string;
  code: string; // ISO 2
  dialCode: string; // e.g. +234
}

export const WORLD_COUNTRIES: Country[] = [
  { name: "Nigeria", flag: "🇳🇬", code: "NG", dialCode: "+234" },
  { name: "United States", flag: "🇺🇸", code: "US", dialCode: "+1" },
  { name: "United Kingdom", flag: "🇬🇧", code: "GB", dialCode: "+44" },
  { name: "Canada", flag: "🇨🇦", code: "CA", dialCode: "+1" },
  { name: "Ghana", flag: "🇬🇭", code: "GH", dialCode: "+233" },
  { name: "Kenya", flag: "🇰🇪", code: "KE", dialCode: "+254" },
  { name: "South Africa", flag: "🇿🇦", code: "ZA", dialCode: "+27" },
  { name: "India", flag: "🇮🇳", code: "IN", dialCode: "+91" },
  { name: "United Arab Emirates", flag: "🇦🇪", code: "AE", dialCode: "+971" },
  { name: "Germany", flag: "🇩🇪", code: "DE", dialCode: "+49" },
  { name: "France", flag: "🇫🇷", code: "FR", dialCode: "+33" },
  { name: "Brazil", flag: "🇧🇷", code: "BR", dialCode: "+55" },
  { name: "Australia", flag: "🇦🇺", code: "AU", dialCode: "+61" },
  { name: "Spain", flag: "🇪🇸", code: "ES", dialCode: "+34" },
  { name: "Italy", flag: "🇮🇹", code: "IT", dialCode: "+39" },
  { name: "Egypt", flag: "🇪🇬", code: "EG", dialCode: "+20" },
  { name: "Pakistan", flag: "🇵🇰", code: "PK", dialCode: "+92" },
  { name: "Philippines", flag: "🇵🇭", code: "PH", dialCode: "+63" },
  { name: "Indonesia", flag: "🇮🇩", code: "ID", dialCode: "+62" },
  { name: "Malaysia", flag: "🇲🇾", code: "MY", dialCode: "+60" },
  { name: "Singapore", flag: "🇸🇬", code: "SG", dialCode: "+65" },
  { name: "Mexico", flag: "🇲🇽", code: "MX", dialCode: "+52" },
  { name: "Argentina", flag: "🇦🇷", code: "AR", dialCode: "+54" },
  { name: "Chile", flag: "🇨🇱", code: "CL", dialCode: "+56" },
  { name: "Colombia", flag: "🇨🇴", code: "CO", dialCode: "+57" },
  { name: "Peru", flag: "🇵🇪", code: "PE", dialCode: "+51" },
  { name: "China", flag: "🇨🇳", code: "CN", dialCode: "+86" },
  { name: "Japan", flag: "🇯🇵", code: "JP", dialCode: "+81" },
  { name: "South Korea", flag: "🇰🇷", code: "KR", dialCode: "+82" },
  { name: "Saudi Arabia", flag: "🇸🇦", code: "SA", dialCode: "+966" },
  { name: "Qatar", flag: "🇶🇦", code: "QA", dialCode: "+974" },
  { name: "Kuwait", flag: "🇰🇼", code: "KW", dialCode: "+965" },
  { name: "Turkey", flag: "🇹🇷", code: "TR", dialCode: "+90" },
  { name: "Netherlands", flag: "🇳🇱", code: "NL", dialCode: "+31" },
  { name: "Sweden", flag: "🇸🇪", code: "SE", dialCode: "+46" },
  { name: "Switzerland", flag: "🇨🇭", code: "CH", dialCode: "+41" },
  { name: "Ireland", flag: "🇮🇪", code: "IE", dialCode: "+353" },
  { name: "Portugal", flag: "🇵🇹", code: "PT", dialCode: "+351" },
  { name: "Belgium", flag: "🇧🇪", code: "BE", dialCode: "+32" },
  { name: "Poland", flag: "🇵🇱", code: "PL", dialCode: "+48" },
  { name: "Ukraine", flag: "🇺🇦", code: "UA", dialCode: "+380" },
  { name: "Israel", flag: "🇮🇱", code: "IL", dialCode: "+972" },
  { name: "New Zealand", flag: "🇳🇿", code: "NZ", dialCode: "+64" }
];

interface CountryPhoneInputProps {
  phoneNumber: string; // e.g. 8145252265
  onChangePhoneNumber: (text: string) => void;
  selectedCountry: Country;
  onSelectCountry: (country: Country) => void;
  label?: string;
  placeholder?: string;
}

export function CountryPhoneInput({
  phoneNumber,
  onChangePhoneNumber,
  selectedCountry,
  onSelectCountry,
  label = "WhatsApp Phone Number",
  placeholder = "814 525 2265"
}: CountryPhoneInputProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Auto-detect user country on load if not set
  useEffect(() => {
    async function autoDetectCountry() {
      try {
        const resp = await fetch("https://ipapi.co/json/");
        if (resp.ok) {
          const data = await resp.json();
          const iso = data.country_code;
          if (iso) {
            const found = WORLD_COUNTRIES.find((c) => c.code.toUpperCase() === iso.toUpperCase());
            if (found) {
              onSelectCountry(found);
            }
          }
        }
      } catch {
        // Fallback to default (Nigeria)
      }
    }
    autoDetectCountry();
  }, []);

  const filteredCountries = WORLD_COUNTRIES.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.dialCode.includes(q) ||
      c.code.toLowerCase().includes(q)
    );
  });

  return (
    <View style={styles.container}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      <View style={styles.inputRow}>
        {/* Country Selector Button */}
        <Pressable
          onPress={() => {
            setSearchQuery("");
            setModalVisible(true);
          }}
          style={({ pressed }) => [styles.countryButton, pressed && styles.countryButtonPressed]}
        >
          <Text style={styles.flagText}>{selectedCountry.flag}</Text>
          <Text style={styles.dialCodeText}>{selectedCountry.dialCode}</Text>
          <Text style={styles.chevronText}>▾</Text>
        </Pressable>

        {/* Telephone Number Input */}
        <TextInput
          style={styles.textInput}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          keyboardType="phone-pad"
          value={phoneNumber}
          onChangeText={(val) => {
            // Filter digits only
            const cleaned = val.replace(/\D/g, "");
            onChangePhoneNumber(cleaned);
          }}
        />
      </View>

      {/* Real-time Country Search Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            {/* Header */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Country Code</Text>
              <Pressable onPress={() => setModalVisible(false)} hitSlop={12}>
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            {/* Real-Time Search Bar */}
            <View style={styles.searchContainer}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search country or dial code..."
                placeholderTextColor={colors.faint}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCapitalize="none"
              />
            </View>

            {/* Country List */}
            <FlatList
              data={filteredCountries}
              keyExtractor={(item) => `${item.code}_${item.dialCode}`}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    onSelectCountry(item);
                    setModalVisible(false);
                  }}
                  style={({ pressed }) => [
                    styles.countryItem,
                    selectedCountry.code === item.code && styles.countryItemSelected,
                    pressed && styles.countryItemPressed
                  ]}
                >
                  <Text style={styles.itemFlag}>{item.flag}</Text>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemDialCode}>{item.dialCode}</Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

import { typography } from "../theme/typography";

const styles = StyleSheet.create({
  container: { gap: 8 },
  label: { color: colors.ink, fontFamily: typography.subheading, fontWeight: "600", fontSize: 15 },
  inputRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  countryButton: {
    height: 56,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#F8F9FB",
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  countryButtonPressed: { opacity: 0.75, backgroundColor: "#E5E7EB" },
  flagText: { fontSize: 20 },
  dialCodeText: { color: colors.ink, fontFamily: typography.heading, fontWeight: "600", fontSize: 17 },
  chevronText: { color: colors.muted, fontSize: 14, fontWeight: "600" },
  textInput: {
    flex: 1,
    height: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    color: colors.ink,
    backgroundColor: colors.white,
    fontFamily: typography.bodyMedium,
    fontSize: 18,
    fontWeight: "500"
  },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalContainer: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "80%",
    padding: 20,
    gap: 14
  },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalTitle: { fontSize: 22, fontFamily: typography.headingBold, fontWeight: "700", color: colors.ink },
  modalCloseText: { fontSize: 20, fontFamily: typography.heading, fontWeight: "600", color: colors.muted },
  searchContainer: { marginBottom: 6 },
  searchInput: {
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    fontSize: 16,
    fontFamily: typography.body,
    color: colors.ink,
    backgroundColor: "#F8F9FB"
  },
  countryItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6"
  },
  countryItemPressed: { backgroundColor: "#EEF2F7" },
  countryItemSelected: { backgroundColor: "#EAFBF1" },
  itemFlag: { fontSize: 24 },
  itemName: { flex: 1, fontSize: 16, fontWeight: "700", color: colors.ink },
  itemDialCode: { fontSize: 16, fontWeight: "800", color: colors.brandDark }
});

import { useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput as RNTextInput,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/contexts/AuthContext";
import {
  requestEmailOtp,
  verifyEmailOtpCode,
} from "../../src/services/email0tp";

const LENGTH = 6;

export default function EmailOtpVerifyScreen() {
  const { email: emailParam, mode } = useLocalSearchParams<{
    email?: string;
    mode?: string;
  }>();
  const { user, markOtpVerified } = useAuth();
  const email = (emailParam || user?.email || "").trim().toLowerCase();

  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(""));
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const inputs = useRef<(RNTextInput | null)[]>([]);

  const code = digits.join("");

  const setDigit = (index: number, value: string) => {
    const char = value.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[index] = char;
    setDigits(next);
    if (char && index < LENGTH - 1) {
      inputs.current[index + 1]?.focus();
    }
  };

  const onKeyPress = (index: number, key: string) => {
    if (key === "Backspace" && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    if (!email) {
      Alert.alert("Error", "Missing email. Go back and try again.");
      return;
    }
    if (code.length !== LENGTH) {
      Alert.alert("Error", "Enter the 6-digit code");
      return;
    }

    setBusy(true);
    try {
      await verifyEmailOtpCode(email, code);
      markOtpVerified();
      // Root navigator moves to family setup or app
    } catch (e: any) {
      Alert.alert("Invalid code", e?.message ?? "Try again");
      setDigits(Array(LENGTH).fill(""));
      inputs.current[0]?.focus();
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (!email) return;
    setResending(true);
    try {
      await requestEmailOtp(email);
      Alert.alert("Sent", "A new code is on its way.");
      setDigits(Array(LENGTH).fill(""));
      inputs.current[0]?.focus();
    } catch (e: any) {
      Alert.alert("Could not resend", e?.message ?? "Try again");
    } finally {
      setResending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-surface"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          paddingHorizontal: 20,
          paddingVertical: 40,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity
          onPress={() => router.back()}
          className="mb-6 h-10 w-10 items-center absolute top-14 left-5 justify-center rounded-full bg-white"
        >
          <Ionicons name="arrow-back" size={20} color="#111827" />
        </TouchableOpacity>

        <View className="rounded-3xl bg-white px-5 py-8 shadow-sm">
          <Text className="mb-2 text-center text-2xl font-bold text-ink">
            Enter code
          </Text>
          <Text className="mb-6 text-center text-sm font-medium text-ink-muted">
            {mode === "signup"
              ? "Confirm your email to finish creating your account."
              : "Enter the code we sent to complete sign-in."}
            {"\n\n"}
            <Text className="font-semibold text-ink">
              {email || "your email"}
            </Text>
          </Text>

          <View className="mb-6 flex-row justify-between gap-2">
            {digits.map((d, i) => (
              <TextInput
                key={i}
                ref={(el) => {
                  inputs.current[i] = el;
                }}
                className="h-14 flex-1 rounded-2xl bg-gray-100 text-center text-xl font-bold text-ink"
                value={d}
                onChangeText={(v) => setDigit(i, v)}
                onKeyPress={({ nativeEvent }) => onKeyPress(i, nativeEvent.key)}
                keyboardType="number-pad"
                maxLength={1}
                selectTextOnFocus
                editable={!busy}
              />
            ))}
          </View>

          <TouchableOpacity
            className={`mb-4 items-center rounded-full bg-primary py-4 ${
              busy ? "opacity-60" : ""
            }`}
            onPress={handleVerify}
            disabled={busy}
            activeOpacity={0.85}
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text className="text-base font-semibold text-white">
                Verify & continue
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleResend}
            disabled={resending || busy}
            className="items-center py-2"
          >
            {resending ? (
              <ActivityIndicator color="#7C3AED" />
            ) : (
              <Text className="text-sm font-medium text-primary">
                Resend code
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

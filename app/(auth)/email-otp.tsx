import { useState } from 'react';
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
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { requestEmailOtp } from '../../src/services/email0tp';

export default function EmailOtpScreen() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSend = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      Alert.alert('Error', 'Enter a valid email address');
      return;
    }

    setBusy(true);
    try {
      await requestEmailOtp(trimmed);
      router.push({
        pathname: '/(auth)/email-otp-verify',
        params: { email: trimmed },
      });
    } catch (e: any) {
      Alert.alert('Could not send code', e?.message ?? 'Try again');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-surface"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: 20,
          paddingVertical: 40,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity
          onPress={() => router.back()}
          className="mb-6 h-10 w-10 items-center justify-center rounded-full bg-white"
        >
          <Ionicons name="arrow-back" size={20} color="#111827" />
        </TouchableOpacity>

        <View className="rounded-3xl bg-white px-5 py-8 shadow-sm">
          <Text className="mb-2 text-center text-2xl font-bold text-ink">
            Sign in with email
          </Text>
          <Text className="mb-6 text-center text-sm font-medium text-ink-muted">
            We’ll send a 6-digit code to your inbox. Enter it on the next
            screen.
          </Text>

          <Text className="mb-1.5 text-sm font-medium text-ink">Email</Text>
          <TextInput
            className="mb-6 rounded-full bg-gray-100 px-5 py-3.5 text-base font-medium text-ink"
            placeholder="you@example.com"
            placeholderTextColor="#9CA3AF"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoCorrect={false}
            editable={!busy}
            autoFocus
          />

          <TouchableOpacity
            className={`items-center rounded-full bg-primary py-4 ${
              busy ? 'opacity-60' : ''
            }`}
            onPress={handleSend}
            disabled={busy}
            activeOpacity={0.85}
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text className="text-base font-semibold text-white">
                Send code
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
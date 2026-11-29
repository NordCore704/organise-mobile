import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { useFonts } from "expo-font";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "../global.css";

import { VaultProvider } from "@/src/contexts/VaultContext";
import { VaultLockProvider } from "@/src/contexts/VaultLockContext";
import { AuthProvider, useAuth } from "../src/contexts/AuthContext";
import { FamilyProvider, useFamily } from "../src/contexts/FamilyContext";
import { MemoriesProvider } from "../src/contexts/MemoriesContext";
import { TasksProvider } from "../src/contexts/TasksContext";

function RootNavigator() {
  const { user, loading: authLoading, otpPending } = useAuth();
  const { families, loading: familyLoading } = useFamily();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (authLoading) return;

    const inAuth = segments[0] === "(auth)";
    const onOtpVerify = inAuth && segments[1] === "email-otp-verify";

    // 1) Logged out
    if (!user) {
      if (!inAuth) {
        router.replace("/(auth)/login");
      }
      return;
    }

    // 2) OTP pending — highest priority, do NOT wait on familyLoading
    if (otpPending) {
      if (!onOtpVerify) {
        router.replace({
          pathname: "/(auth)/email-otp-verify",
          params: {
            email: user.email ?? "",
            mode: "session",
          },
        });
      }
      return;
    }

    // 3) Only after OTP is done, wait for families
    if (familyLoading) return;

    // 4) Fully verified routing
    if (families.length === 0 && segments[0] !== "(family)") {
      router.replace("/(family)");
      return;
    }

    if (families.length > 0 && (inAuth || segments[0] === "(family)")) {
      router.replace("/(app)/(tabs)");
    }

    console.log("nav", { otpPending, segments: [...segments], uid: user?.uid });
  }, [user, families, authLoading, familyLoading, otpPending, segments]);

  const onOtpVerify =
    segments[0] === "(auth)" && segments[1] === "email-otp-verify";

  if (user && otpPending && !onOtpVerify) {
    return (
      <View className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator size="large" color="#7C3AED" />
      </View>
    );
  }

  if (authLoading || (user && !otpPending && familyLoading)) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  // if (!user) {
  //   router.replace('/(auth)/welcome');
  //   return;
  // }

  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(family)" />
        <Stack.Screen name="(app)" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return (
      <View className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator size="large" color="#7C3AED" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <FamilyProvider>
          <TasksProvider>
            <MemoriesProvider>
              <VaultLockProvider>
                <VaultProvider>
                  <RootNavigator />
                </VaultProvider>
              </VaultLockProvider>
            </MemoriesProvider>
          </TasksProvider>
        </FamilyProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

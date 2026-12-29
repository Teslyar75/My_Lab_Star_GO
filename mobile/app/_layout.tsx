import React, { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { onHostMessage, postToHost } from "../src/integration/host";
import { JamendoAccessModal } from "../src/components/JamendoAccessModal";
import { useAuthStore } from "../src/store/useAuthStore";
import { useLibraryStore } from "../src/store/useLibraryStore";
import { usePlayerStore } from "../src/store/usePlayerStore";
import { useSkinStore } from "../src/store/useSkinStore";
import { COLORS, getSkinAccent } from "../src/utils/theme";

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();

  const user = useAuthStore((s) => s.user);
  const isGuest = useAuthStore((s) => s.isGuest);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const serverOrigin = useAuthStore((s) => s.serverOrigin);
  const bootstrap = useAuthStore((s) => s.bootstrap);

  const activeSkin = useSkinStore((s) => s.activeSkin);
  const loadSkins = useSkinStore((s) => s.loadSkins);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const resetLibrary = useLibraryStore((s) => s.reset);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Встроен в Star Typing: имя пилота и «замолчи», когда заиграло радио программы.
  useEffect(() => {
    if (!isInitialized) return;
    const off = onHostMessage((m) => {
      if (m.type === "context") useAuthStore.getState().setPilotName(String(m.callsign ?? ""));
      if (m.type === "pause" && usePlayerStore.getState().isPlaying) void usePlayerStore.getState().togglePlayPause();
    });
    postToHost("ready");
    return off;
  }, [isInitialized]);

  useEffect(() => {
    if (!isInitialized) return;
    const inAuthGroup = segments[0] === "(auth)";
    const hasAccess = Boolean(user) || isGuest;

    if (!hasAccess && !inAuthGroup) {
      router.replace("/(auth)/login");
    } else if (hasAccess && inAuthGroup) {
      router.replace(isGuest ? "/(tabs)/skins" : "/(tabs)");
    }
  }, [isInitialized, user, isGuest, segments, router]);

  useEffect(() => {
    if (!isInitialized) return;
    if (user) {
      void loadSkins(true);
      void loadLibrary();
    } else if (isGuest) {
      resetLibrary();
      void loadSkins(false);
    } else {
      resetLibrary();
    }
  }, [isInitialized, user, isGuest, serverOrigin, loadSkins, loadLibrary, resetLibrary]);

  if (!isInitialized) {
    return (
      <SafeAreaProvider>
        <View style={styles.splash}>
          <StatusBar style="light" />
          <ActivityIndicator size="large" color={getSkinAccent(activeSkin)} />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.bg },
        }}
      >
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="album/[id]" />
        <Stack.Screen name="playlist/[id]" />
        <Stack.Screen
          name="player"
          options={{
            presentation: "modal",
            animation: "slide_from_bottom",
          }}
        />
      </Stack>
      <JamendoAccessModal />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
  },
});

import Ionicons from "@expo/vector-icons/Ionicons";
import { StatusBar } from "expo-status-bar";
import React, { useEffect } from "react";
import { BackHandler, Pressable, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { StarWindows } from "./src/star/StarWindows";
import { useAccount } from "./src/star/store";
import { useReader, type Tab } from "./src/store";
import { alpha } from "./src/themes";
import { useT, useTheme, type IconName } from "./src/ui/kit";
import { EditScreen, ReadScreen } from "./src/ui/reading";
import { MeasureScreen, RsvpScreen, SchulteScreen } from "./src/ui/speed";
import { CatalogTab, ShelfTab, SkinsTab, SpeedTab } from "./src/ui/tabs";

const TABS: { id: Tab; icon: IconName; on: IconName }[] = [
  { id: "shelf", icon: "library-outline", on: "library" },
  { id: "catalog", icon: "globe-outline", on: "globe" },
  { id: "speed", icon: "flash-outline", on: "flash" },
  { id: "skins", icon: "color-palette-outline", on: "color-palette" },
];

function Shell() {
  const th = useTheme();
  const tr = useT();
  const insets = useSafeAreaInsets();
  const { ready, embedded, lang, tab, screen, go, init } = useReader();
  useEffect(() => init(), [init]);
  useEffect(() => { if (ready) void useAccount.getState().init(!embedded); }, [ready, embedded]);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      const s = useReader.getState();
      if (s.screen && "id" in s.screen && (s.screen.name === "edit" || s.screen.name === "rsvp")) void s.open({ name: "read", id: s.screen.id });
      else if (s.screen) void s.open(null);
      else if (s.tab !== "shelf") s.go("shelf");
      else return false;
      return true;
    });
    return () => back.remove();
  }, []);

  if (!ready) return <View style={{ flex: 1, backgroundColor: th.bg }} />;
  if (screen) {
    return (
      <View style={{ flex: 1, backgroundColor: th.bg }}>
        <StatusBar style={th.dark ? "light" : "dark"} />
        {screen.name === "read" ? <ReadScreen key={screen.id} id={screen.id} /> : screen.name === "edit" ? <EditScreen key={screen.id} id={screen.id} />
          : screen.name === "rsvp" ? <RsvpScreen key={screen.id} id={screen.id} /> : screen.name === "measure" ? <MeasureScreen key={screen.id} id={screen.id} /> : <SchulteScreen />}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: th.bg }}>
      <StatusBar style={th.dark ? "light" : "dark"} />
      <View style={{ flex: 1, paddingTop: insets.top }}>
        {tab === "shelf" ? <ShelfTab /> : tab === "catalog" ? <CatalogTab /> : tab === "speed" ? <SpeedTab /> : <SkinsTab />}
      </View>
      <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: th.surface, borderTopWidth: 1, borderTopColor: alpha(th.accent, 0.25), paddingTop: 8, paddingBottom: Math.max(insets.bottom, 8) }}>
        {/* Внутри программы скин и язык общие с ней: выбирать их отдельно не нужно. */}
        {TABS.filter((x) => !(embedded && x.id === "skins")).map((x) => {
          const on = x.id === tab;
          const color = on ? th.accent : th.muted;
          return (
            <Pressable key={x.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => go(x.id)} style={{ flex: 1, alignItems: "center", gap: 3, minHeight: 44 }}>
              <Ionicons name={on ? x.on : x.icon} size={22} color={color} />
              <Text numberOfLines={1} style={{ color, fontSize: 11, fontWeight: "600" }}>{tr(x.id)}</Text>
            </Pressable>
          );
        })}
      </View>
      {embedded ? null : <StarWindows app="reader" name="Star Reader" lang={lang} look={th} />}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}

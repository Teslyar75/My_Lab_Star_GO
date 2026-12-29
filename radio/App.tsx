import Ionicons from "@expo/vector-icons/Ionicons";
import { StatusBar } from "expo-status-bar";
import React, { useEffect } from "react";
import { BackHandler, Pressable, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { StarWindows } from "./src/star/StarWindows";
import { useAccount } from "./src/star/store";
import { useRadio, type Tab } from "./src/store";
import { alpha } from "./src/themes";
import { useT, useTheme, type IconName } from "./src/ui/kit";
import { MiniPlayer, PlayerScreen } from "./src/ui/player";
import { AirScreen, FavsScreen, SearchScreen, SkinsScreen } from "./src/ui/screens";

const TABS: { id: Tab; icon: IconName; on: IconName }[] = [
  { id: "air", icon: "radio-outline", on: "radio" },
  { id: "search", icon: "search-outline", on: "search" },
  { id: "favs", icon: "star-outline", on: "star" },
  { id: "skins", icon: "color-palette-outline", on: "color-palette" },
];

function Shell() {
  const th = useTheme();
  const tr = useT();
  const insets = useSafeAreaInsets();
  const { ready, embedded, lang, tab, playerOpen, go, openPlayer, init } = useRadio();
  useEffect(() => init(), [init]);
  useEffect(() => { if (ready) void useAccount.getState().init(!embedded); }, [ready, embedded]);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      const now = useRadio.getState();
      if (now.playerOpen) openPlayer(false);
      else if (now.tab !== "air") go("air");
      else return false;
      return true;
    });
    return () => back.remove();
  }, [go, openPlayer]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: th.bg }} />;
  return (
    <View style={{ flex: 1, backgroundColor: th.bg }}>
      <StatusBar style={th.dark ? "light" : "dark"} />
      <View style={{ flex: 1, paddingTop: insets.top }}>
        {tab === "air" ? <AirScreen /> : tab === "search" ? <SearchScreen /> : tab === "favs" ? <FavsScreen /> : <SkinsScreen />}
      </View>
      <MiniPlayer />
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
      {playerOpen ? <PlayerScreen /> : null}
      {embedded ? null : <StarWindows app="radio" name="Star Radio" lang={lang} look={th} />}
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

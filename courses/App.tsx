import Ionicons from "@expo/vector-icons/Ionicons";
import { StatusBar } from "expo-status-bar";
import React, { useEffect } from "react";
import { BackHandler, Pressable, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { key } from "./src/content";
import { StarWindows } from "./src/star/StarWindows";
import { useAccount } from "./src/star/store";
import { useCourses, type Tab } from "./src/store";
import { alpha } from "./src/themes";
import { ArticleScreen } from "./src/ui/article";
import { useT, useTheme, type IconName } from "./src/ui/kit";
import { CourseScreen, CoursesTab, SavedTab, SearchTab, SkinsTab, TermsTab } from "./src/ui/tabs";

const TABS: { id: Tab; icon: IconName; on: IconName }[] = [
  { id: "courses", icon: "school-outline", on: "school" },
  { id: "search", icon: "search-outline", on: "search" },
  { id: "terms", icon: "list-outline", on: "list" },
  { id: "saved", icon: "bookmark-outline", on: "bookmark" },
  { id: "skins", icon: "color-palette-outline", on: "color-palette" },
];
const SCREENS: Record<Tab, () => React.JSX.Element> = { courses: CoursesTab, search: SearchTab, terms: TermsTab, saved: SavedTab, skins: SkinsTab };

function Shell() {
  const th = useTheme();
  const tr = useT();
  const insets = useSafeAreaInsets();
  const { ready, embedded, lang, tab, course, place, go, init } = useCourses();
  useEffect(() => init(), [init]);
  useEffect(() => { if (ready) void useAccount.getState().init(!embedded); }, [ready, embedded]);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => useCourses.getState().back());
    return () => back.remove();
  }, []);

  if (!ready) return <View style={{ flex: 1, backgroundColor: th.bg }} />;
  const Screen = SCREENS[tab];
  return (
    <View style={{ flex: 1, backgroundColor: th.bg }}>
      <StatusBar style={th.dark ? "light" : "dark"} />
      {/* Экраны под статьёй не убираем: «назад» возвращает к тому же месту списка и тому же запросу. */}
      <View style={{ flex: 1, display: course || place ? "none" : "flex", paddingTop: insets.top }}><Screen /></View>
      {course ? <View style={{ flex: 1, display: place ? "none" : "flex" }}><CourseScreen key={course} id={course} /></View> : null}
      {place ? <ArticleScreen key={key(place)} place={place} /> : null}
      {place ? null : (
        <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: th.surface, borderTopWidth: 1, borderTopColor: alpha(th.accent, 0.25), paddingTop: 8, paddingBottom: Math.max(insets.bottom, 8) }}>
          {/* Внутри программы скин и язык общие с ней: выбирать их отдельно не нужно. */}
          {TABS.filter((x) => !(embedded && x.id === "skins")).map((x) => {
            const on = x.id === tab;
            const color = on ? th.accent : th.muted;
            return (
              <Pressable key={x.id} accessibilityRole="tab" accessibilityLabel={tr(x.id)} accessibilityState={{ selected: on }} onPress={() => go(x.id)} style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 3, minHeight: 44 }}>
                <Ionicons name={on ? x.on : x.icon} size={22} color={color} />
                <Text numberOfLines={1} style={{ color, fontSize: 11, fontWeight: "600" }}>{tr(x.id)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {embedded ? null : <StarWindows app="courses" name="Star Courses" lang={lang} look={th} />}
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

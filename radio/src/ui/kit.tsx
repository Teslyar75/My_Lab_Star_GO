import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useState } from "react";
import { ActivityIndicator, FlatList, Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { t, type Key } from "../i18n";
import { youtubeUrl } from "../icy";
import { stationId, stationSub, type Station } from "../stations";
import { useRadio } from "../store";
import { alpha, THEMES, type Theme } from "../themes";

export type IconName = React.ComponentProps<typeof Ionicons>["name"];

export const useTheme = (): Theme => THEMES[useRadio((s) => s.skin)];
export function useT(): (key: Key, arg?: string | number) => string {
  const lang = useRadio((s) => s.lang);
  return (key, arg) => t(lang, key, arg);
}

export const openYoutube = (title: string) => void Linking.openURL(youtubeUrl(title)).catch(() => undefined);

/** Логотип станции; нет или не загрузился — антенна, как в радиорубке. */
export function Logo({ s, size, radius = 10 }: { s: Station; size: number | "100%"; radius?: number }) {
  const th = useTheme();
  const [bad, setBad] = useState("");
  const box = { width: size, aspectRatio: 1, borderRadius: radius, backgroundColor: th.raised } as const;
  if (/^https?:\/\//.test(s.favicon) && bad !== s.favicon) {
    return <Image source={{ uri: s.favicon }} style={box} resizeMode="contain" onError={() => setBad(s.favicon)} />;
  }
  return (
    <View style={[box, st.center]}>
      <Ionicons name="radio-outline" size={size === "100%" ? 48 : size * 0.5} color={th.accent} />
    </View>
  );
}

export function Star({ s, size = 18, style }: { s: Station; size?: number; style?: object }) {
  const th = useTheme();
  const tr = useT();
  const on = useRadio((x) => x.favs.some((f) => stationId(f) === stationId(s)));
  const toggle = useRadio((x) => x.toggleFav);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr("star")}
      accessibilityState={{ selected: on }}
      hitSlop={8}
      onPress={(e) => { e.stopPropagation?.(); toggle(s); }}
      style={style}
    >
      <Ionicons name={on ? "star" : "star-outline"} size={size} color={th.second} />
    </Pressable>
  );
}

const useActive = (s: Station) => useRadio((x) => !!x.station && stationId(x.station) === stationId(s) && (x.playing || x.loading));

export function StationCard({ s }: { s: Station }) {
  const th = useTheme();
  const on = useActive(s);
  const { play, pause } = useRadio.getState();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={s.name}
      onPress={() => (on ? pause() : void play(s))}
      style={({ pressed }) => [st.card, { backgroundColor: th.surface, borderColor: on ? th.accent : alpha(th.accent, 0.22), opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={{ marginBottom: 8 }}>
        <Logo s={s} size="100%" />
        {s.countrycode ? (
          <View style={[st.badge, { backgroundColor: th.accent }]}>
            <Text style={{ color: th.bg, fontSize: 10, fontWeight: "800" }}>{s.countrycode}</Text>
          </View>
        ) : null}
        <Star s={s} size={16} style={[st.fab, { top: 6, backgroundColor: alpha(th.bg, 0.85) }]} />
        <View style={[st.fab, { bottom: 6, backgroundColor: th.accent }]}>
          <Ionicons name={on ? "pause" : "play"} size={16} color={th.bg} />
        </View>
      </View>
      <Text numberOfLines={1} style={{ color: on ? th.accent : th.text, fontSize: 14, fontWeight: "700" }}>{s.name}</Text>
      <Text numberOfLines={1} style={{ color: th.muted, fontSize: 12, marginTop: 2 }}>{stationSub(s) || "—"}</Text>
    </Pressable>
  );
}

export function StationRow({ s }: { s: Station }) {
  const th = useTheme();
  const on = useActive(s);
  const { play, pause } = useRadio.getState();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={s.name}
      onPress={() => (on ? pause() : void play(s))}
      style={({ pressed }) => [st.row, { backgroundColor: on ? alpha(th.accent, 0.14) : "transparent", opacity: pressed ? 0.7 : 1 }]}
    >
      <Logo s={s} size={46} radius={8} />
      <View style={st.grow}>
        <Text numberOfLines={1} style={{ color: on ? th.accent : th.text, fontSize: 15, fontWeight: "700" }}>{s.name}</Text>
        <Text numberOfLines={1} style={{ color: th.muted, fontSize: 12, marginTop: 2 }}>{stationSub(s) || "—"}</Text>
      </View>
      <Star s={s} size={20} style={st.tap} />
      <Ionicons name={on ? "pause-circle" : "play-circle"} size={32} color={th.accent} />
    </Pressable>
  );
}

export function Banner({ title, subtitle }: { title: string; subtitle?: string }) {
  const th = useTheme();
  const lang = useRadio((s) => s.lang);
  return (
    <View style={[st.banner, { borderColor: alpha(th.accent, 0.3), backgroundColor: th.surface }]}>
      <Image source={th.banner} style={st.fill} resizeMode="cover" />
      <LinearGradient colors={[alpha(th.bg, 0.05), alpha(th.bg, 0.55), alpha(th.bg, 0.94)]} style={st.fill} />
      <View style={{ padding: 16 }}>
        <Text style={{ color: th.accent, fontSize: 11, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase" }}>
          {th.name[lang] ?? th.name.en}
        </Text>
        <Text numberOfLines={1} style={{ color: th.text, fontSize: 24, fontWeight: "800" }}>{title}</Text>
        {subtitle ? <Text numberOfLines={2} style={{ color: th.text, opacity: 0.85, fontSize: 13, marginTop: 2 }}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

export function Section({ title, hint, action, children }: { title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  const th = useTheme();
  return (
    <View style={{ marginBottom: 22 }}>
      <View style={st.sectionHead}>
        <View style={st.grow}>
          <Text accessibilityRole="header" style={{ color: th.text, fontSize: 19, fontWeight: "800" }}>{title}</Text>
          {hint ? <Text style={{ color: th.muted, fontSize: 12, marginTop: 2 }}>{hint}</Text> : null}
        </View>
        {action}
      </View>
      {children}
    </View>
  );
}

export function Carousel({ items }: { items: Station[] }) {
  return (
    <FlatList
      horizontal
      data={items}
      keyExtractor={stationId}
      initialNumToRender={5}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
      renderItem={({ item }) => <StationCard s={item} />}
    />
  );
}

export function Pill({ label, icon, on, onPress }: { label: string; icon?: IconName; on?: boolean; onPress: () => void }) {
  const th = useTheme();
  const color = on ? th.bg : th.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={({ pressed }) => [st.pill, { borderColor: th.accent, backgroundColor: on ? th.accent : "transparent", opacity: pressed ? 0.7 : 1 }]}
    >
      {icon ? <Ionicons name={icon} size={14} color={color} /> : null}
      <Text numberOfLines={1} style={{ color, fontSize: 13, fontWeight: "700", flexShrink: 1 }}>{label}</Text>
    </Pressable>
  );
}

export function Note({ text, busy }: { text: string; busy?: boolean }) {
  const th = useTheme();
  return (
    <View style={{ alignItems: "center", gap: 10, padding: 24 }}>
      {busy ? <ActivityIndicator color={th.accent} /> : null}
      <Text style={{ color: th.muted, fontSize: 14, textAlign: "center" }}>{text}</Text>
    </View>
  );
}

/** Название трека: нажатие ищет его на YouTube, как в радиорубке. */
export function TrackLink({ center }: { center?: boolean }) {
  const th = useTheme();
  const tr = useT();
  const track = useRadio((s) => s.track);
  const playing = useRadio((s) => s.playing);
  const noTitles = useRadio((s) => s.noTitles);
  if (!track) {
    return <Text style={{ color: th.muted, fontSize: 13, textAlign: center ? "center" : "left" }}>{playing ? tr(noTitles ? "noMeta" : "waitMeta") : tr("silence")}</Text>;
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${tr("youtube")}: ${track}`}
      onPress={() => openYoutube(track)}
      style={({ pressed }) => [st.track, center && { justifyContent: "center" }, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Ionicons name="logo-youtube" size={18} color={th.danger} />
      <Text numberOfLines={2} style={{ color: th.text, fontSize: 15, fontWeight: "600", textDecorationLine: "underline", flexShrink: 1 }}>{track}</Text>
    </Pressable>
  );
}

export const st = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  grow: { flex: 1, minWidth: 0 },
  fill: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  card: { width: 148, borderRadius: 14, padding: 10, borderWidth: 1 },
  badge: { position: "absolute", top: 6, left: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  fab: { position: "absolute", right: 6, width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  tap: { padding: 6 },
  banner: { height: 148, borderRadius: 20, overflow: "hidden", margin: 16, marginTop: 8, borderWidth: 1, justifyContent: "flex-end" },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, marginBottom: 10 },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, minHeight: 34, borderRadius: 999, borderWidth: 1, maxWidth: "100%" },
  track: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
});

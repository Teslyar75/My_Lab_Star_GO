import Ionicons from "@expo/vector-icons/Ionicons";
import Slider from "@react-native-community/slider";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { stationSub } from "../stations";
import { useRadio } from "../store";
import { alpha } from "../themes";
import { Logo, openYoutube, Star, st, TrackLink, useT, useTheme } from "./kit";

function PlayButton({ size }: { size: number }) {
  const th = useTheme();
  const tr = useT();
  const { playing, loading, toggle } = useRadio();
  const on = playing || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr(on ? "pause" : "play")}
      hitSlop={8}
      onPress={(e) => { e.stopPropagation?.(); toggle(); }}
      style={[st.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: th.accent }]}
    >
      {loading ? <ActivityIndicator color={th.bg} /> : <Ionicons name={on ? "pause" : "play"} size={size * 0.5} color={th.bg} />}
    </Pressable>
  );
}

function Step({ dir, size }: { dir: 1 | -1; size: number }) {
  const th = useTheme();
  const tr = useT();
  const step = useRadio((x) => x.step);
  const none = useRadio((x) => !x.favs.length);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={tr(dir > 0 ? "next" : "prev")} disabled={none} hitSlop={8}
      onPress={(e) => { e.stopPropagation?.(); step(dir); }} style={[st.tap, { opacity: none ? 0.35 : 1 }]}>
      <Ionicons name={dir > 0 ? "play-skip-forward" : "play-skip-back"} size={size} color={th.text} />
    </Pressable>
  );
}

export function MiniPlayer() {
  const th = useTheme();
  const { station, track, error, openPlayer } = useRadio();
  if (!station) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={station.name} onPress={() => openPlayer(true)}
      style={[s.mini, { backgroundColor: th.raised, borderTopColor: alpha(th.accent, 0.4) }]}>
      <Logo s={station} size={42} radius={8} />
      <View style={st.grow}>
        <Text numberOfLines={1} style={{ color: th.text, fontSize: 14, fontWeight: "700" }}>{station.name}</Text>
        <Text
          numberOfLines={1}
          accessibilityRole={track ? "link" : undefined}
          onPress={track ? (e) => { e.stopPropagation?.(); openYoutube(track); } : undefined}
          style={{ color: error ? th.danger : track ? th.accent : th.muted, fontSize: 12, marginTop: 1, textDecorationLine: track ? "underline" : "none" }}
        >
          {error || track || stationSub(station)}
        </Text>
      </View>
      <PlayButton size={38} />
      <Step dir={1} size={22} />
    </Pressable>
  );
}

export function PlayerScreen() {
  const th = useTheme();
  const tr = useT();
  const insets = useSafeAreaInsets();
  const { station, playing, error, volume, setVolume, history, openPlayer } = useRadio();
  if (!station) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: th.bg, zIndex: 5 }]}>
      <Image source={th.banner} style={[st.fill, { opacity: 0.35 }]} resizeMode="cover" />
      <LinearGradient colors={[alpha(th.bg, 0.4), alpha(th.bg, 0.88), th.bg]} style={st.fill} />
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: insets.top + 10, paddingHorizontal: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr("close")} hitSlop={10} onPress={() => openPlayer(false)} style={[s.top, { backgroundColor: alpha(th.accent, 0.16) }]}>
          <Ionicons name="chevron-down" size={26} color={th.text} />
        </Pressable>
        <Text style={[st.grow, { color: playing ? th.accent : th.muted, textAlign: "center", fontSize: 13, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase" }]}>
          {tr(playing ? "onAir" : "silence")}
        </Text>
        <Star s={station} size={26} style={s.top} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: insets.bottom + 24, gap: 16 }}>
        <View style={{ alignItems: "center" }}>
          <View style={{ width: "62%", maxWidth: 260 }}><Logo s={station} size="100%" radius={24} /></View>
        </View>
        <View style={{ gap: 4 }}>
          <Text style={{ color: th.text, fontSize: 22, fontWeight: "800", textAlign: "center" }}>{station.name}</Text>
          <Text style={{ color: th.muted, fontSize: 13, textAlign: "center" }}>{stationSub(station)}</Text>
        </View>
        {error ? <Text accessibilityRole="alert" style={{ color: th.danger, textAlign: "center" }}>{error}</Text> : <TrackLink center />}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 28 }}>
          <Step dir={-1} size={30} />
          <PlayButton size={72} />
          <Step dir={1} size={30} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Ionicons name="volume-low" size={20} color={th.muted} />
          <Slider style={{ flex: 1, height: 36 }} minimumValue={0} maximumValue={1} value={volume} onValueChange={setVolume}
            minimumTrackTintColor={th.accent} maximumTrackTintColor={alpha(th.accent, 0.3)} thumbTintColor={th.accent} />
          <Ionicons name="volume-high" size={20} color={th.muted} />
        </View>
        {history.length ? (
          <View>
            <Text style={{ color: th.text, fontSize: 16, fontWeight: "800", marginBottom: 6 }}>{tr("history")}</Text>
            {history.map((x) => (
              <Pressable key={x} accessibilityRole="link" accessibilityLabel={`${tr("youtube")}: ${x}`} onPress={() => openYoutube(x)} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 9 }}>
                <Ionicons name="logo-youtube" size={16} color={th.danger} />
                <Text style={[st.grow, { color: th.text, fontSize: 14 }]}>{x}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  mini: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 9, borderTopWidth: 1 },
  top: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});

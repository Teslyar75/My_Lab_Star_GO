import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t, type Key } from "../i18n";
import { useCourses } from "../store";
import { alpha, THEMES, type Theme } from "../themes";

export type IconName = React.ComponentProps<typeof Ionicons>["name"];
export const useTheme = (): Theme => THEMES[useCourses((s) => s.skin)];
export function useT(): (key: Key, arg?: string | number) => string {
  const lang = useCourses((s) => s.lang);
  return (key, arg) => t(lang, key, arg);
}

export function Btn({ label, icon, onPress, on, kind = "line", disabled, style }: {
  label: string; icon?: IconName; onPress: () => void; on?: boolean; kind?: "line" | "main" | "danger"; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const th = useTheme();
  const base = kind === "danger" ? th.danger : th.accent;
  const fill = kind === "main" || on;
  const color = fill ? th.bg : base;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on, disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [st.btn, { borderColor: base, backgroundColor: fill ? base : "transparent", opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }, style]}
    >
      {icon ? <Ionicons name={icon} size={17} color={color} /> : null}
      <Text style={{ color, fontSize: 14, fontWeight: "700", flexShrink: 1, textAlign: "center" }}>{label}</Text>
    </Pressable>
  );
}

export function IconBtn({ icon, label, onPress, color, size = 24 }: { icon: IconName; label: string; onPress: () => void; color?: string; size?: number }) {
  const th = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress} style={({ pressed }) => [st.icon, { opacity: pressed ? 0.6 : 1 }]}>
      <Ionicons name={icon} size={size} color={color ?? th.text} />
    </Pressable>
  );
}

/** Шапка экрана поверх вкладок: назад, название, действия. */
export function TopBar({ title, onBack, children }: { title: string; onBack: () => void; children?: React.ReactNode }) {
  const th = useTheme();
  const tr = useT();
  const top = useSafeAreaInsets().top;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingTop: top + 4, paddingBottom: 4, paddingHorizontal: 6, backgroundColor: th.surface, borderBottomWidth: 1, borderBottomColor: alpha(th.accent, 0.25) }}>
      <IconBtn icon="chevron-back" label={tr("close")} onPress={onBack} />
      <Text numberOfLines={1} accessibilityRole="header" style={{ flex: 1, minWidth: 0, color: th.text, fontSize: 16, fontWeight: "700" }}>{title}</Text>
      {children}
    </View>
  );
}

export function Banner({ title, subtitle }: { title: string; subtitle: string }) {
  const th = useTheme();
  const lang = useCourses((s) => s.lang);
  return (
    <View style={[st.banner, { borderColor: alpha(th.accent, 0.3), backgroundColor: th.surface }]}>
      <Image source={th.banner} style={st.fill} resizeMode="cover" />
      <LinearGradient colors={[alpha(th.bg, 0.05), alpha(th.bg, 0.55), alpha(th.bg, 0.94)]} style={st.fill} />
      <View style={{ padding: 16 }}>
        <Text style={{ color: th.accent, fontSize: 11, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase" }}>{th.name[lang] ?? th.name.en}</Text>
        <Text numberOfLines={1} style={{ color: th.text, fontSize: 24, fontWeight: "800" }}>{title}</Text>
        <Text numberOfLines={2} style={{ color: th.text, opacity: 0.85, fontSize: 13, marginTop: 2 }}>{subtitle}</Text>
      </View>
    </View>
  );
}

export function Head({ children }: { children: string }) {
  const th = useTheme();
  return <Text accessibilityRole="header" style={{ color: th.text, fontSize: 19, fontWeight: "800", marginHorizontal: 16, marginBottom: 10 }}>{children}</Text>;
}

export function Note({ text, busy, danger }: { text: string; busy?: boolean; danger?: boolean }) {
  const th = useTheme();
  return (
    <View accessibilityRole={danger ? "alert" : undefined} style={{ alignItems: "center", gap: 10, padding: 20 }}>
      {busy ? <ActivityIndicator color={th.accent} /> : null}
      <Text style={{ color: danger ? th.danger : th.muted, fontSize: 14, lineHeight: 20, textAlign: "center" }}>{text}</Text>
    </View>
  );
}

export function Bar({ part }: { part: number }) {
  const th = useTheme();
  return (
    <View style={{ height: 4, borderRadius: 2, backgroundColor: alpha(th.accent, 0.2), overflow: "hidden" }}>
      <View style={{ height: 4, width: `${Math.round(part * 100)}%`, backgroundColor: th.accent }} />
    </View>
  );
}

export const st = StyleSheet.create({
  fill: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, minHeight: 44, borderRadius: 12, borderWidth: 1 },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  banner: { height: 140, borderRadius: 20, overflow: "hidden", margin: 16, marginTop: 8, borderWidth: 1, justifyContent: "flex-end" },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, minWidth: 0 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});

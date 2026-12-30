import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useAccount } from "../star/store";
import { text } from "../star/texts";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LANGS, type Lang } from "../i18n";
import { filterLists, searchStations, skinStations, stationId, topStations, type Station } from "../stations";
import { LIMITS, useRadio } from "../store";
import { alpha, SKIN_IDS, THEMES } from "../themes";
import { Banner, Carousel, Note, Pill, Section, StationRow, st, useT, useTheme } from "./kit";

export function AirScreen() {
  const tr = useT();
  const th = useTheme();
  const { callsign, embedded, lang, favs, recent, go } = useRadio();
  const { profile, show } = useAccount();
  const who = callsign || profile?.nickname;
  const [top, setTop] = useState<Station[]>([]);
  const [waves, setWaves] = useState<Station[]>([]);
  const [state, setState] = useState<"busy" | "ok" | "err">("busy");

  const load = useCallback(async () => {
    setState("busy");
    try {
      setTop(await topStations(LIMITS));
      setState("ok");
    } catch {
      setState("err");
    }
  }, []);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    let alive = true;
    setWaves([]);
    void skinStations(th.waves, LIMITS).then((w) => { if (alive) setWaves(w); });
    return () => { alive = false; };
  }, [th]);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
      <Banner title={who ? tr("hello", who) : tr("title")} subtitle={tr("subtitle")} />
      {embedded ? null : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, marginBottom: 18 }}>
          <Pill icon="person-circle-outline" label={profile?.nickname ?? text(lang, "account")} onPress={() => show("account")} />
          <Pill icon="apps-outline" label={text(lang, "apps")} onPress={() => show("apps")} />
          <Pill icon="qr-code-outline" label={text(lang, "share")} onPress={() => show("share")} />
        </View>
      )}
      <Section title={tr("top")} hint={tr("topHint")} action={<Pill label={tr("refresh")} icon="refresh" onPress={() => void load()} />}>
        {top.length ? <Carousel items={top} /> : <Note busy={state === "busy"} text={tr(state === "err" ? "errNet" : state === "busy" ? "loading" : "empty")} />}
      </Section>
      {favs.length ? <Section title={tr("favs")} action={<Pill label={tr("all")} onPress={() => go("favs")} />}><Carousel items={favs} /></Section> : null}
      {waves.length ? <Section title={tr("waves")}><Carousel items={waves} /></Section> : null}
      {recent.length ? <Section title={tr("recent")}><Carousel items={recent} /></Section> : null}
      <Section title={tr("genres")}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16 }}>
          {["pop", "rock", "jazz", "classical", "electronic", "chillout", "ambient", "news", "80s", "hiphop", "folk", "metal"].map((g) => (
            <Pill key={g} label={g} onPress={() => go("search", g)} />
          ))}
        </View>
      </Section>
    </ScrollView>
  );
}

type Opt = { value: string; label: string };

function Select({ label, value, empty, options, onChange }: { label: string; value: string; empty: string; options: Opt[]; onChange: (v: string) => void }) {
  const th = useTheme();
  const tr = useT();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const all = useMemo(() => [{ value: "", label: empty }, ...options], [empty, options]);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)} style={[s.select, { borderColor: alpha(th.accent, 0.45), backgroundColor: th.surface }]}>
        <View style={st.grow}>
          <Text style={{ color: th.muted, fontSize: 11 }}>{label}</Text>
          <Text numberOfLines={1} style={{ color: th.text, fontSize: 14 }}>{all.find((o) => o.value === value)?.label ?? value}</Text>
        </View>
        <Ionicons name="chevron-down" size={16} color={th.accent} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel={tr("close")} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)" }} onPress={() => setOpen(false)} />
        <View style={[s.sheet, { backgroundColor: th.surface, paddingBottom: insets.bottom + 8 }]}>
          <Text style={{ color: th.text, fontSize: 17, fontWeight: "800", padding: 16 }}>{label}</Text>
          <FlatList
            data={all}
            keyExtractor={(o) => o.value || "*"}
            initialNumToRender={16}
            renderItem={({ item }) => (
              <Pressable accessibilityRole="button" onPress={() => { onChange(item.value); setOpen(false); }} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
                <Text style={{ color: item.value === value ? th.accent : th.text, fontSize: 15 }}>{item.label}</Text>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </>
  );
}

export function SearchScreen() {
  const tr = useT();
  const th = useTheme();
  const startTag = useRadio((x) => x.tag);
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [language, setLanguage] = useState("");
  const [tag, setTag] = useState(startTag);
  const [lists, setLists] = useState<{ countries: Opt[]; languages: Opt[]; tags: Opt[] }>({ countries: [], languages: [], tags: [] });
  const [found, setFound] = useState<Station[]>([]);
  const [note, setNote] = useState<"" | "busy" | "err" | "ok">("");

  useEffect(() => {
    const plain = (v: string): Opt => ({ value: v, label: v });
    void filterLists().then((l) =>
      setLists({ countries: l.countries.map((c) => ({ value: c.code, label: `${c.name} (${c.code})` })), languages: l.languages.map(plain), tags: l.tags.map(plain) }));
  }, []);

  // Ответ на старый запрос не затирает новый.
  const last = React.useRef(0);
  const find = async (f: { name: string; country: string; language: string; tag: string }) => {
    const mine = ++last.current;
    setNote("busy");
    try {
      const rows = await searchStations(f, LIMITS);
      if (mine !== last.current) return;
      setFound(rows);
      setNote("ok");
    } catch {
      if (mine === last.current) setNote("err");
    }
  };
  useEffect(() => {
    if (startTag) void find({ name: "", country: "", language: "", tag: startTag });
  }, [startTag]);
  const now = { name, country, language, tag };
  const pick = (part: Partial<typeof now>) => void find({ ...now, ...part });

  return (
    <FlatList
      data={found}
      keyExtractor={stationId}
      renderItem={({ item }) => <StationRow s={item} />}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: 24 }}
      ListHeaderComponent={
        <View style={{ padding: 16, gap: 10 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput
              value={name}
              onChangeText={setName}
              onSubmitEditing={() => pick({})}
              placeholder={tr("placeholder")}
              placeholderTextColor={th.muted}
              accessibilityLabel={tr("search")}
              returnKeyType="search"
              style={[s.input, { color: th.text, backgroundColor: th.surface, borderColor: alpha(th.accent, 0.45) }]}
            />
            <Pressable accessibilityRole="button" accessibilityLabel={tr("find")} onPress={() => pick({})} style={[s.go, { backgroundColor: th.accent }]}>
              <Ionicons name="search" size={20} color={th.bg} />
            </Pressable>
          </View>
          <Select label={tr("country")} value={country} empty={tr("allCountries")} options={lists.countries} onChange={(v) => { setCountry(v); pick({ country: v }); }} />
          <Select label={tr("language")} value={language} empty={tr("allLangs")} options={lists.languages} onChange={(v) => { setLanguage(v); pick({ language: v }); }} />
          <Select label={tr("genre")} value={tag} empty={tr("allTags")} options={lists.tags} onChange={(v) => { setTag(v); pick({ tag: v }); }} />
          {note === "ok" && found.length ? <Text style={{ color: th.muted, fontSize: 13 }}>{tr("found", found.length)}</Text> : null}
        </View>
      }
      ListEmptyComponent={note ? <Note busy={note === "busy"} text={tr(note === "busy" ? "loading" : note === "err" ? "errNet" : "empty")} /> : undefined}
    />
  );
}

export function FavsScreen() {
  const tr = useT();
  const favs = useRadio((x) => x.favs);
  return (
    <FlatList
      data={favs}
      keyExtractor={stationId}
      renderItem={({ item }) => <StationRow s={item} />}
      contentContainerStyle={{ paddingBottom: 24 }}
      ListHeaderComponent={<Banner title={tr("favs")} />}
      ListEmptyComponent={<Note text={tr("noFavs")} />}
    />
  );
}

export function SkinsScreen() {
  const tr = useT();
  const th = useTheme();
  const { skin, setSkin, lang, setLang, embedded, own, followHost } = useRadio();
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
      <View style={{ padding: 16, gap: 12 }}>
        {embedded ? <View style={{ flexDirection: "row" }}><Pill label={tr("asProgram")} on={!own} onPress={followHost} /></View> : null}
        {SKIN_IDS.map((id) => {
          const x = THEMES[id];
          const on = id === skin && (own || !embedded);
          return (
            <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setSkin(id)}
              style={[s.skin, { borderColor: on ? th.accent : alpha(x.accent, 0.35), borderWidth: on ? 3 : 1 }]}>
              <Image source={x.banner} style={st.fill} resizeMode="cover" />
              <View style={[s.skinName, { backgroundColor: alpha(x.bg, 0.85) }]}>
                <Text style={{ color: x.text, fontSize: 15, fontWeight: "800" }}>{x.name[lang] ?? x.name.en}</Text>
                {on ? <Ionicons name="checkmark-circle" size={18} color={x.accent} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {embedded ? null : <Section title={tr("uiLang")}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16 }}>
          {(Object.keys(LANGS) as Lang[]).map((l) => <Pill key={l} label={LANGS[l]} on={l === lang} onPress={() => setLang(l)} />)}
        </View>
      </Section>}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  input: { flex: 1, minWidth: 0, height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 16 },
  go: { width: 46, height: 46, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  select: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 6 },
  sheet: { maxHeight: "70%", borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  skin: { height: 96, borderRadius: 16, overflow: "hidden", justifyContent: "flex-end" },
  skinName: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 6 },
});

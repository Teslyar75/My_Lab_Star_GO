import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useDeferredValue, useMemo, useState } from "react";
import { FlatList, Image, Pressable, ScrollView, SectionList, Text, TextInput, View } from "react-native";
import { BOOK } from "../book";
import { fold, key, name, type Article, type Course, type Place } from "../content";
import { LANGS, type Lang } from "../i18n";
import { useAccount } from "../star/store";
import { text as starText } from "../star/texts";
import { useCourses } from "../store";
import { alpha, SKIN_IDS, THEMES } from "../themes";
import { Banner, Bar, Btn, Head, Note, st, TopBar, useT, useTheme, type IconName } from "./kit";

const ICONS: Record<string, IconName> = {
  python: "logo-python", golang: "code-slash", sql: "server", mongo: "leaf", html: "logo-html5", css: "logo-css3", javascript: "logo-javascript",
  datascience: "bar-chart", ml: "trending-up", neural: "git-network", pytorch: "flame", networks: "globe", algorithms: "git-branch", patterns: "extension-puzzle", architecture: "business",
};

function Row({ icon, title, note, done, onPress, children }: { icon?: IconName; title: string; note?: string; done?: boolean; onPress: () => void; children?: React.ReactNode }) {
  const th = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, marginBottom: 8, padding: 12, minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: alpha(th.accent, 0.22), backgroundColor: th.surface, opacity: pressed ? 0.75 : 1 })}>
      {icon ? <Ionicons name={icon} size={24} color={th.accent} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={{ color: th.text, fontSize: 15, fontWeight: "700" }}>{title}</Text>
        {note ? <Text numberOfLines={3} style={{ color: th.muted, fontSize: 13, lineHeight: 18 }}>{note}</Text> : null}
        {children}
      </View>
      <Ionicons name={done ? "checkmark-circle" : "chevron-forward"} size={18} color={done ? th.ok : th.muted} />
    </Pressable>
  );
}

function Section({ children }: { children: string }) {
  const th = useTheme();
  return <Text accessibilityRole="header" style={{ color: th.second, fontSize: 13, fontWeight: "800", marginHorizontal: 16, marginTop: 14, marginBottom: 8 }}>{children}</Text>;
}

function Input({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  const th = useTheme();
  return (
    <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={th.muted} value={value} onChangeText={onChange} autoCorrect={false} autoCapitalize="none" returnKeyType="search" clearButtonMode="while-editing"
      style={[st.input, { margin: 16, marginBottom: 12, color: th.text, backgroundColor: th.surface, borderColor: alpha(th.accent, 0.45) }]} />
  );
}

const readIn = (course: string, read: Set<string>): number =>
  BOOK.articles(course).filter((a) => read.has(key({ course, article: a.id }))).length;

export function CoursesTab() {
  const tr = useT();
  const th = useTheme();
  const { lang, read, last, callsign, embedded, open, openCourse } = useCourses();
  const { profile, show } = useAccount();
  const seen = useMemo(() => new Set(read), [read]);
  const who = callsign || profile?.nickname;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
      <Banner title={who ? tr("hello", who) : tr("title")} subtitle={tr("subtitle")} />
      {embedded ? null : (
        <View style={[st.wrap, { paddingHorizontal: 16, marginBottom: 14 }]}>
          <Btn icon="person-circle-outline" label={profile?.nickname ?? starText(lang, "account")} onPress={() => show("account")} />
          <Btn icon="apps-outline" label={starText(lang, "apps")} onPress={() => show("apps")} />
          <Btn icon="qr-code-outline" label={starText(lang, "share")} onPress={() => show("share")} />
        </View>
      )}
      {last ? <Btn kind="main" icon="play" label={`${tr("continue")}: ${BOOK.article(last)!.title}`} onPress={() => open(last)} style={{ marginHorizontal: 16, marginBottom: 6 }} /> : null}
      {tr("ruOnly") ? <Text style={{ color: th.muted, fontSize: 13, marginHorizontal: 16, marginTop: 8 }}>{tr("ruOnly")}</Text> : null}
      {BOOK.data.groups.map((g) => (
        <View key={g.courses[0]!.id}>
          <Section>{name(g.title, lang)}</Section>
          {g.courses.map((c) => {
            const all = BOOK.articles(c.id).length;
            const n = readIn(c.id, seen);
            return (
              <Row key={c.id} icon={ICONS[c.id] ?? "book"} title={name(c.title, lang)} done={n === all} onPress={() => openCourse(c.id)}
                note={n ? tr("read", `${n} / ${all}`) : tr("counts", all)}>{n ? <Bar part={n / all} /> : null}</Row>
            );
          })}
        </View>
      ))}
      <Text style={{ color: th.muted, fontSize: 13, lineHeight: 19, margin: 16 }}>💻 {tr("more")}</Text>
    </ScrollView>
  );
}

function groups(c: Course): { title: string; data: Article[] }[] {
  const out: { title: string; data: Article[] }[] = [];
  for (const a of c.lessons) {
    if (out.at(-1)?.title !== a.module) out.push({ title: a.module ?? "", data: [] });
    out.at(-1)!.data.push(a);
  }
  return out;
}

export function CourseScreen({ id }: { id: string }) {
  const tr = useT();
  const th = useTheme();
  const { lang, read, back, open } = useCourses();
  const seen = useMemo(() => new Set(read), [read]);
  const course = BOOK.course(id)!;
  const sections = useMemo(() => [...groups(course), { title: tr("deeper"), data: course.extra }], [course, tr]);
  return (
    <View style={{ flex: 1 }}>
      <TopBar title={name(course.title, lang)} onBack={back} />
      <SectionList
        sections={sections} keyExtractor={(a) => a.id} stickySectionHeadersEnabled={false} initialNumToRender={30} contentContainerStyle={{ paddingBottom: 28 }}
        renderSectionHeader={({ section }) => <Section>{section.title}</Section>}
        renderItem={({ item }) => <Row title={item.title} done={seen.has(key({ course: id, article: item.id }))} onPress={() => open({ course: id, article: item.id })} />}
        ListFooterComponent={
          <View>
            <Section>{tr("glossary")}</Section>
            {course.terms.map(([term, meaning]) => (
              <Text key={term} selectable style={{ color: th.text, fontSize: 15, lineHeight: 22, marginHorizontal: 16, marginBottom: 10 }}>
                <Text style={{ fontWeight: "800", color: th.accent }}>{term}</Text> — {meaning}
              </Text>
            ))}
          </View>
        }
      />
    </View>
  );
}

const where = (p: Place, lang: string): string => name(BOOK.course(p.course)!.title, lang);

export function SearchTab() {
  const tr = useT();
  const { lang, open } = useCourses();
  const [q, setQ] = useState("");
  const late = useDeferredValue(q);
  const hits = useMemo(() => BOOK.search(late), [late]);
  return (
    <FlatList data={hits} keyExtractor={key} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}
      ListHeaderComponent={<Input label={tr("find")} value={q} onChange={setQ} />}
      ListEmptyComponent={<Note text={tr(late.trim().length > 1 ? "nothing" : "empty")} />}
      renderItem={({ item }) => <Row icon={ICONS[item.course]} title={item.title} note={`${where(item, lang)} · ${item.snippet}`} onPress={() => open({ course: item.course, article: item.article })} />}
    />
  );
}

const TERMS = BOOK.terms();

export function TermsTab() {
  const tr = useT();
  const th = useTheme();
  const { lang, openCourse } = useCourses();
  const [q, setQ] = useState("");
  const want = fold(useDeferredValue(q).trim());
  const rows = useMemo(() => {
    if (!want) return TERMS;
    const head = TERMS.filter((x) => fold(x.term).includes(want));
    return [...head, ...TERMS.filter((x) => !fold(x.term).includes(want) && fold(x.meaning).includes(want))];
  }, [want]);
  return (
    <FlatList data={rows} keyExtractor={(x) => `${x.course}/${x.term}`} keyboardShouldPersistTaps="handled" initialNumToRender={14} contentContainerStyle={{ paddingBottom: 24 }}
      ListHeaderComponent={<Input label={tr("hint")} value={q} onChange={setQ} />}
      ListEmptyComponent={<Note text={tr("nothing")} />}
      renderItem={({ item }) => (
        <View style={{ marginHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: alpha(th.accent, 0.15) }}>
          <Text style={{ color: th.accent, fontSize: 16, fontWeight: "800" }}>{item.term}</Text>
          <Text selectable style={{ color: th.text, fontSize: 15, lineHeight: 21, marginTop: 2 }}>{item.meaning}</Text>
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => openCourse(item.course)} style={{ alignSelf: "flex-start", paddingVertical: 4 }}>
            <Text style={{ color: th.muted, fontSize: 12, textDecorationLine: "underline" }}>{where({ course: item.course, article: "" }, lang)}</Text>
          </Pressable>
        </View>
      )}
    />
  );
}

export function SavedTab() {
  const tr = useT();
  const { lang, saved, open } = useCourses();
  return (
    <FlatList data={saved} keyExtractor={key} contentContainerStyle={{ paddingTop: 16, paddingBottom: 24 }}
      ListHeaderComponent={<Head>{tr("saved")}</Head>}
      ListEmptyComponent={<Note text={tr("noSaved")} />}
      renderItem={({ item }) => <Row icon={ICONS[item.course]} title={BOOK.article(item)!.title} note={where(item, lang)} onPress={() => open(item)} />}
    />
  );
}

export function SkinsTab() {
  const tr = useT();
  const th = useTheme();
  const { skin, own, embedded, lang, set, setSkin, followHost } = useCourses();
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
      <View style={{ padding: 16, gap: 12 }}>
        {embedded ? <Btn icon="link-outline" label={tr("asProgram")} on={!own} onPress={followHost} /> : null}
        {SKIN_IDS.map((id) => {
          const x = THEMES[id];
          const on = id === skin && (own || !embedded);
          return (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={x.name[lang] ?? x.name.en} accessibilityState={{ selected: on }} onPress={() => setSkin(id)} style={{ height: 92, borderRadius: 16, overflow: "hidden", justifyContent: "flex-end", borderColor: on ? th.accent : alpha(x.accent, 0.35), borderWidth: on ? 3 : 1 }}>
              <Image source={x.banner} style={st.fill} resizeMode="cover" />
              <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 6, backgroundColor: alpha(x.bg, 0.85) }}>
                <Text style={{ color: x.text, fontSize: 15, fontWeight: "800" }}>{x.name[lang] ?? x.name.en}</Text>
                {on ? <Ionicons name="checkmark-circle" size={18} color={x.accent} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {embedded ? null : <Head>{tr("language")}</Head>}
      {embedded ? null : <View style={[st.wrap, { paddingHorizontal: 16 }]}>
        {(Object.keys(LANGS) as Lang[]).map((l) => <Btn key={l} label={LANGS[l]} on={l === lang} onPress={() => set({ lang: l })} />)}
      </View>}
    </ScrollView>
  );
}

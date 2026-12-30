import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useRef, useState } from "react";
import { Alert, FlatList, Image, Linking, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useAccount } from "../star/store";
import { text as starText } from "../star/texts";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pickFile } from "../files";
import { guessTitle } from "../formats";
import { GOALS, minutes, streak, week } from "../habit";
import { LANGS, type Lang } from "../i18n";
import { bookPage, catalog, CLASSICS, downloadBook, fileText, hostShelf, hostText, toHostShelf, type CatalogBook, type HostBook } from "../source";
import { useReader, type BookMeta } from "../store";
import { alpha, SKIN_IDS, THEMES } from "../themes";
import { Banner, Bar, Btn, Head, IconBtn, Note, st, useT, useTheme } from "./kit";

const ask = (text: string, yes: string, no: string, act: () => void) => {
  if (Platform.OS === "web") {
    if (window.confirm(text)) act();
  } else Alert.alert(text, undefined, [{ text: no, style: "cancel" }, { text: yes, style: "destructive", onPress: act }]);
};

function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const th = useTheme();
  const tr = useT();
  const bottom = useSafeAreaInsets().bottom;
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel={tr("close")} style={{ flex: 1, minHeight: 40, backgroundColor: "rgba(0,0,0,0.5)" }} onPress={onClose} />
      <View style={{ maxHeight: "85%", backgroundColor: th.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingBottom: bottom + 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 16 }}>
          <Text accessibilityRole="header" style={{ flex: 1, color: th.text, fontSize: 17, fontWeight: "800" }}>{title}</Text>
          <IconBtn icon="close" label={tr("close")} onPress={onClose} />
        </View>
        {children}
      </View>
    </Modal>
  );
}

function BookRow({ b }: { b: BookMeta }) {
  const th = useTheme();
  const tr = useT();
  const { open, remove } = useReader.getState();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={b.title} onPress={() => void open({ name: "read", id: b.id })}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, marginBottom: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: alpha(th.accent, 0.22), backgroundColor: th.surface, opacity: pressed ? 0.75 : 1 })}>
      <Ionicons name="book" size={26} color={th.accent} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text numberOfLines={2} style={{ color: th.text, fontSize: 15, fontWeight: "700" }}>{b.title}</Text>
        <Text numberOfLines={1} style={{ color: th.muted, fontSize: 12 }}>{[b.author, tr("words", b.words.toLocaleString()), `${Math.round(b.percent * 100)}%`].filter(Boolean).join(" · ")}</Text>
        <Bar part={b.percent} />
      </View>
      <IconBtn icon="trash-outline" size={19} color={th.muted} label={`${tr("remove")}: ${b.title}`} onPress={() => ask(tr("removeAsk", b.title), tr("remove"), tr("cancel"), () => void remove(b.id))} />
    </Pressable>
  );
}

/** Привычка: минуты сегодня, неделя столбиками, серия и цель. */
function TodayCard() {
  const tr = useT();
  const th = useTheme();
  const { days, goal, lang, books, set } = useReader();
  const now = new Date();
  const min = minutes(days, now);
  const run = streak(days, now, goal);
  const done = books.filter((b) => b.percent >= 1).length;
  const rows = week(days, now);
  const top = Math.max(goal, ...rows.map((d) => d.min));
  return (
    <View testID="today" style={{ marginHorizontal: 16, marginTop: 8, marginBottom: 14, padding: 14, gap: 10, borderRadius: 16, borderWidth: 1, borderColor: alpha(th.accent, 0.3), backgroundColor: th.surface }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 14 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={{ color: th.muted, fontSize: 13 }}>{tr("today")}</Text>
          <Text style={{ color: min >= goal ? th.ok : th.text, fontSize: 26, fontWeight: "800" }}>{tr("min", min)}{min >= goal ? " ✓" : ""}</Text>
          <Text style={{ color: run ? th.second : th.muted, fontSize: 13, fontWeight: "700" }}>{run ? "🔥 " : ""}{tr("streakDays", run)}</Text>
        </View>
        <View accessible accessibilityLabel={rows.map((d) => d.min).join(", ")} style={{ flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
          {rows.map((d) => (
            <View key={+d.day} style={{ alignItems: "center", gap: 3 }}>
              <View style={{ width: 16, height: 48, borderRadius: 5, justifyContent: "flex-end", backgroundColor: alpha(th.accent, 0.12), overflow: "hidden" }}>
                <View style={{ height: d.min ? Math.max(4, (48 * d.min) / top) : 0, backgroundColor: d.min >= goal ? th.ok : th.accent }} />
              </View>
              <Text style={{ color: th.muted, fontSize: 10 }}>{d.day.toLocaleDateString(lang, { weekday: "narrow" })}</Text>
            </View>
          ))}
        </View>
      </View>
      <Bar part={Math.min(1, min / goal)} />
      <View style={[st.wrap, { alignItems: "center" }]}>
        <Pressable accessibilityRole="button" onPress={() => set({ goal: GOALS[(GOALS.indexOf(goal) + 1) % GOALS.length]! })} style={{ minHeight: 36, justifyContent: "center", flexGrow: 1 }}>
          <Text style={{ color: th.accent, fontSize: 13, fontWeight: "700" }}>{tr("goal", goal)} ›</Text>
        </Pressable>
        {done ? <Text style={{ color: th.muted, fontSize: 13 }}>{tr("finished", done)}</Text> : null}
      </View>
    </View>
  );
}

export function ShelfTab() {
  const tr = useT();
  const th = useTheme();
  const { books, callsign, embedded, lang, add, open } = useReader();
  const { profile, show } = useAccount();
  const who = callsign || profile?.nickname;
  const [note, setNote] = useState<{ text: string; bad?: boolean; busy?: boolean } | null>(null);
  const [paste, setPaste] = useState(false);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [host, setHost] = useState<HostBook[] | null>(null);
  const [hostOpen, setHostOpen] = useState(false);
  const list = [...books].sort((a, b) => b.opened - a.opened);
  const last = list[0];

  const run = async (job: () => Promise<BookMeta | null>) => {
    setNote({ text: tr("loading"), busy: true });
    try {
      const b = await job();
      setNote(null);
      if (b) await open({ name: "read", id: b.id });
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      setNote({ bad: true, text: tr(code === "unsupported" ? "unsupported" : /bad_file|too_big|empty|http_4/.test(code) ? "badFile" : "fail") });
    }
  };
  const fromFile = () => run(async () => {
    const f = await pickFile();
    if (!f) return null;
    const body = await fileText(f);
    return add({ title: guessTitle(f.name, body) }, body);
  });
  const showHost = async () => {
    setHostOpen(true);
    setHost(null);
    setHost(await hostShelf().catch(() => []));
  };

  return (
    <>
      <FlatList
        data={list}
        keyExtractor={(b) => b.id}
        renderItem={({ item }) => <BookRow b={item} />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListHeaderComponent={
          <View>
            <Banner title={who ? tr("hello", who) : tr("title")} subtitle={tr("subtitle")} />
            {embedded ? null : (
              <View style={[st.wrap, { paddingHorizontal: 16, marginBottom: 14 }]}>
                <Btn icon="person-circle-outline" label={profile?.nickname ?? starText(lang, "account")} onPress={() => show("account")} />
                <Btn icon="apps-outline" label={starText(lang, "apps")} onPress={() => show("apps")} />
                <Btn icon="qr-code-outline" label={starText(lang, "share")} onPress={() => show("share")} />
              </View>
            )}
            {last && last.percent > 0 && last.percent < 1 ? (
              <Btn kind="main" icon="play" label={`${tr("continue")}: ${last.title.slice(0, 40)}`} onPress={() => void open({ name: "read", id: last.id })} style={{ marginHorizontal: 16, marginBottom: 10 }} />
            ) : null}
            <View style={[st.wrap, { paddingHorizontal: 16, marginBottom: 6 }]}>
              <Btn icon="folder-open-outline" label={tr("openFile")} onPress={() => void fromFile()} />
              <Btn icon="clipboard-outline" label={tr("paste")} onPress={() => setPaste(true)} />
              {embedded ? <Btn icon="library-outline" label={tr("fromProgram")} onPress={() => void showHost()} /> : null}
            </View>
            {books.length ? <TodayCard /> : null}
            <Text style={{ color: th.muted, fontSize: 12, marginHorizontal: 16, marginBottom: 16 }}>{tr("files")}{embedded ? ", PDF" : ""}</Text>
            {note ? <Note text={note.text} busy={note.busy} danger={note.bad} /> : null}
            <Head>{tr("myBooks")}</Head>
          </View>
        }
        ListEmptyComponent={<Note text={tr("noBooks")} />}
      />
      <Sheet open={paste} title={tr("paste")} onClose={() => setPaste(false)}>
        <View style={{ padding: 16, paddingTop: 0, gap: 10 }}>
          <TextInput accessibilityLabel={tr("bookTitle")} placeholder={tr("bookTitle")} placeholderTextColor={th.muted} value={title} onChangeText={setTitle} style={[st.input, { color: th.text, borderColor: alpha(th.accent, 0.45) }]} />
          <TextInput accessibilityLabel={tr("text")} placeholder={tr("text")} placeholderTextColor={th.muted} value={text} onChangeText={setText} multiline textAlignVertical="top" style={[st.input, { color: th.text, borderColor: alpha(th.accent, 0.45), height: 220 }]} />
          <Btn kind="main" label={tr("save")} disabled={!text.trim()} onPress={() => {
            const body = text.replace(/\r\n?/g, "\n");
            setPaste(false);
            setText("");
            setTitle("");
            void run(() => add({ title: title.trim() || guessTitle("", body) }, body));
          }} />
        </View>
      </Sheet>
      <Sheet open={hostOpen} title={tr("fromProgram")} onClose={() => setHostOpen(false)}>
        {host === null ? <Note busy text={tr("loading")} /> : (
          <FlatList data={host} keyExtractor={(b) => String(b.id)} ListEmptyComponent={<Note text={tr("notFound")} />} renderItem={({ item }) => (
            <Pressable accessibilityRole="button" onPress={() => { setHostOpen(false); void run(async () => add(item, await hostText(item.id))); }} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
              <Text style={{ color: th.text, fontSize: 15, fontWeight: "700" }}>{item.title}</Text>
              <Text style={{ color: th.muted, fontSize: 12 }}>{[item.author, tr("words", item.words.toLocaleString())].filter(Boolean).join(" · ")}</Text>
            </Pressable>
          )} />
        )}
      </Sheet>
    </>
  );
}

const BOOK_LANGS = ["", "en", "de", "fr", "es", "it", "ru"];
const LANG_NAME: Record<string, string> = LANGS;

export function CatalogTab() {
  const tr = useT();
  const th = useTheme();
  const { add, open } = useReader.getState();
  const [q, setQ] = useState("");
  const [lang, setLang] = useState("");
  const [rows, setRows] = useState<CatalogBook[]>(CLASSICS);
  const [head, setHead] = useState<"popular" | "classics" | "find">("classics");
  const [state, setState] = useState<"" | "busy" | "down">("");
  const [getting, setGetting] = useState(0);
  const [failed, setFailed] = useState<CatalogBook | null>(null);
  const last = useRef(0);

  const load = async (query: string, code: string) => {
    const mine = ++last.current;
    setState("busy");
    try {
      const got = await catalog(query.trim(), code);
      if (mine !== last.current) return;
      setRows(got);
      setHead(query.trim() ? "find" : "popular");
      setState("");
    } catch {
      if (mine !== last.current) return;
      setRows(CLASSICS);
      setHead("classics");
      setState("down");
    }
  };
  useEffect(() => void load("", ""), []);

  const take = async (b: CatalogBook) => {
    if (getting) return;
    setGetting(b.id);
    setFailed(null);
    try {
      const made = await add({ title: b.title, author: b.author, lang: b.lang }, await downloadBook(b));
      await open({ name: "read", id: made.id });
    } catch {
      setFailed(b);
    } finally {
      setGetting(0);
    }
  };

  return (
    <FlatList
      data={rows}
      keyExtractor={(b) => String(b.id)}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: 24 }}
      ListHeaderComponent={
        <View style={{ paddingTop: 12 }}>
          <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16 }}>
            <TextInput accessibilityLabel={tr("search")} placeholder={tr("search")} placeholderTextColor={th.muted} value={q} onChangeText={setQ} onSubmitEditing={() => void load(q, lang)} returnKeyType="search"
              style={[st.input, { flex: 1, color: th.text, backgroundColor: th.surface, borderColor: alpha(th.accent, 0.45) }]} />
            <Btn kind="main" icon="search" label={tr("find")} onPress={() => void load(q, lang)} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 16 }}>
            {BOOK_LANGS.map((l) => <Btn key={l || "*"} label={l ? LANG_NAME[l]! : tr("anyLang")} on={l === lang} onPress={() => { setLang(l); void load(q, l); }} />)}
          </ScrollView>
          {state === "busy" ? <Note busy text={tr("loading")} /> : state === "down" ? <Note text={tr("catalogDown")} /> : null}
          {failed ? (
            <View style={{ alignItems: "center", marginBottom: 12 }}>
              <Note danger text={tr("downloadFail")} />
              <Btn icon="open-outline" label={tr("bookPage")} onPress={() => void Linking.openURL(bookPage(failed)).catch(() => undefined)} />
            </View>
          ) : null}
          <Head>{tr(head)}</Head>
        </View>
      }
      ListEmptyComponent={state ? undefined : <Note text={tr("notFound")} />}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" accessibilityLabel={item.title} onPress={() => void take(item)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10, opacity: pressed || (getting && getting !== item.id) ? 0.5 : 1 })}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={2} style={{ color: th.text, fontSize: 15, fontWeight: "700" }}>{item.title}</Text>
            <Text numberOfLines={1} style={{ color: th.muted, fontSize: 12, marginTop: 2 }}>{[item.author, item.lang.toUpperCase()].filter(Boolean).join(" · ")}</Text>
          </View>
          <Ionicons name={getting === item.id ? "hourglass-outline" : "download-outline"} size={24} color={th.accent} />
        </Pressable>
      )}
    />
  );
}

export function SpeedTab() {
  const tr = useT();
  const th = useTheme();
  const { books, best, open } = useReader();
  const book = [...books].sort((a, b) => b.opened - a.opened)[0];
  const [warn, setWarn] = useState(false);
  const start = (name: "rsvp" | "measure") => (book ? void open({ name, id: book.id }) : setWarn(true));
  const cards = [
    { id: "rsvp", icon: "flash", hint: tr("rsvpHint"), best: "", go: () => start("rsvp") },
    { id: "measure", icon: "speedometer", hint: tr("measureHint"), best: best.measure ? tr("wpm", best.measure) : "", go: () => start("measure") },
    { id: "schulte", icon: "grid", hint: tr("schulteHint"), best: best.schulte ? tr("sec", best.schulte) : "", go: () => void open({ name: "schulte" }) },
  ] as const;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text accessibilityRole="header" style={{ color: th.text, fontSize: 24, fontWeight: "800" }}>{tr("speed")}</Text>
      {book ? <Text style={{ color: th.muted, fontSize: 14 }}>{book.title}</Text> : null}
      {warn && !book ? <Note danger text={tr("needBook")} /> : null}
      {cards.map((c) => (
        <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={tr(c.id)} onPress={c.go} style={({ pressed }) => ({ flexDirection: "row", gap: 14, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: alpha(th.accent, 0.35), backgroundColor: th.surface, opacity: pressed ? 0.75 : 1 })}>
          <Ionicons name={c.icon} size={30} color={th.accent} />
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text style={{ color: th.text, fontSize: 17, fontWeight: "800" }}>{tr(c.id)}</Text>
            <Text style={{ color: th.muted, fontSize: 14, lineHeight: 20 }}>{c.hint}</Text>
            {c.best ? <Text style={{ color: th.second, fontSize: 13, fontWeight: "700" }}>{tr("best", c.best)}</Text> : null}
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function SkinsTab() {
  const tr = useT();
  const th = useTheme();
  const { skin, own, embedded, lang, set, setSkin, followHost } = useReader();
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
      <View style={{ padding: 16, gap: 12 }}>
        {embedded ? <Btn icon="link-outline" label={tr("asProgram")} on={!own} onPress={followHost} /> : null}
        {SKIN_IDS.map((id) => {
          const x = THEMES[id];
          const on = id === skin && (own || !embedded);
          return (
            <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setSkin(id)} style={{ height: 92, borderRadius: 16, overflow: "hidden", justifyContent: "flex-end", borderColor: on ? th.accent : alpha(x.accent, 0.35), borderWidth: on ? 3 : 1 }}>
              <Image source={x.banner} style={st.fill} resizeMode="cover" />
              <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 6, backgroundColor: alpha(x.bg, 0.85) }}>
                <Text style={{ color: x.text, fontSize: 15, fontWeight: "800" }}>{x.name[lang] ?? x.name.en}</Text>
                {on ? <Ionicons name="checkmark-circle" size={18} color={x.accent} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {embedded ? null : <Head>{tr("uiLang")}</Head>}
      {embedded ? null : <View style={[st.wrap, { paddingHorizontal: 16 }]}>
        {(Object.keys(LANGS) as Lang[]).map((l) => <Btn key={l} label={LANGS[l]} on={l === lang} onPress={() => set({ lang: l })} />)}
      </View>}
    </ScrollView>
  );
}

export const sendToProgram = (b: BookMeta, body: string) => toHostShelf(b.author ? `${b.title} · ${b.author}` : b.title, b.lang, body);
export { Sheet };

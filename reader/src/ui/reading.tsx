/** Чтение книги и её подготовка к скорочтению. */
import Ionicons from "@expo/vector-icons/Ionicons";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookText, inRanges, merge, pack, toggleBlock, type Place } from "../bookModel";
import type { Key } from "../i18n";
import { minutesLeft, sectionAt, sections, wordsIn } from "../pages";
import { inkOf, PADS } from "../paper";
import { sentences } from "../sentences";
import { findExtras, useReader, type BookMeta, type Found, type Mark } from "../store";
import { alpha } from "../themes";
import { Bar, Btn, IconBtn, Note, st, TopBar, useT, useTheme } from "./kit";
import { useVoice } from "../voice";
import { FocusView, FOOT, lineOf, marksOf, PagesView, Para, type Seen, type Turner } from "./page";
import { ContentsSheet, LookSheet, QuoteSheet, VoiceBar } from "./sheets";
import { sendToProgram, Sheet } from "./tabs";

export function useBook(id: string): { meta: BookMeta; book: BookText } | null {
  const meta = useReader((s) => s.books.find((b) => b.id === id));
  const text = useReader((s) => (s.text?.id === id ? s.text.body : null));
  const drop = meta?.drop;
  const book = useMemo(() => (text !== null && drop ? new BookText(text, drop) : null), [text, drop]);
  return meta && book ? { meta, book } : null;
}

const TICK = 5;                                  // секунд между отметками времени чтения
const AWAY = 90_000;                             // столько без касаний — читатель отошёл

export function ReadScreen({ id }: { id: string }) {
  const data = useBook(id);
  const { open, patch, font, look, voice, readFor, best, embedded } = useReader();
  const tr = useT();
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const ink = inkOf(look.paper, th);
  const [bars, setBars] = useState(true);
  const [seen, setSeen] = useState<Seen | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [contents, setContents] = useState<"chapters" | "marks" | "find" | null>(null);
  const [quote, setQuote] = useState<number | null>(null);
  const [note, setNote] = useState<Key | null>(null);
  const view = useRef<Turner>(null);
  const touched = useRef(Date.now());
  const live = useRef(data);
  live.current = data;
  const book = data?.book ?? null;
  // Опорные буквы — сотни кусочков текста на странице: разделы для них короче.
  const list = useMemo(() => (book ? sections(book, look.bold ? 1500 : undefined) : []), [book, look.bold]);
  const lang = data?.meta.lang ?? "";
  const reader = useVoice(book, lang, voice, (row) => list[sectionAt(list, row)]?.to ?? row);
  const speaking = reader.at !== null;

  useEffect(() => {
    void activateKeepAwakeAsync("reader").catch(() => undefined);      // экран не гаснет, пока книга открыта
    return () => { void deactivateKeepAwake("reader").catch(() => undefined); };
  }, []);
  const talk = useRef(speaking);
  talk.current = speaking;
  useEffect(() => {
    const timer = setInterval(() => {
      const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
      if (!talk.current && (hidden || Date.now() - touched.current > AWAY)) return;
      if (readFor(TICK)) setNote("goalDone");
    }, TICK * 1000);
    return () => clearInterval(timer);
  }, [readFor]);
  useEffect(() => {
    if (note === null) return;
    const timer = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(timer);
  }, [note]);
  useEffect(() => { if (reader.failed) setNote("noVoice"); }, [reader.failed]);

  const onSeen = (s: Seen) => {
    const d = live.current;
    touched.current = Date.now();
    setSeen(s);
    if (!d) return;
    const percent = s.last ? 1 : d.book.progress(s.place);
    if (s.place.block !== d.meta.place.block || s.place.word !== d.meta.place.word || percent !== d.meta.percent) patch(id, { place: s.place, percent });
  };
  const start = useMemo(() => data?.meta.place ?? { block: 0, word: 0 }, [book, look.mode]);

  if (!data || !book) return <Note busy text={tr("loading")} />;
  const { meta } = data;
  const marks = meta.marks ?? [];
  const row = book.row(meta.place);
  const go = (place: Place) => { setContents(null); view.current?.goto(place); };
  const listen = (from: number, sent: number) => { setQuote(null); reader.say({ row: from, sent }); };
  const listenHere = () => {
    const text = book.all[book.shown[row]!]!;
    let words = 0, sent = 0;
    for (const s of sentences(text)) { words += wordsIn(s); if (words > meta.place.word) break; sent += 1; }
    listen(row, sent);
  };
  const save = (m: Omit<Mark, "id" | "at">) => {
    const rest = m.to < m.from ? marks : marks.filter((x) => x.block !== m.block || x.to < m.from || x.from > m.to);   // новая цитата заменяет задетые
    patch(id, { marks: [...rest, { ...m, id: `${Date.now().toString(36)}${marks.length}`, at: Date.now() }] });
    setQuote(null);
  };
  const flag = marks.find((m) => m.to < m.from && m.block === meta.place.block);
  const toggleFlag = () => (flag ? patch(id, { marks: marks.filter((m) => m !== flag) })
    : save({ block: meta.place.block, from: 0, to: -1, color: 0, note: "", text: book.all[book.shown[row]!]!.slice(0, 140) }));

  const part = seen ? list[seen.section] : undefined;
  const wordsTo = (r: number) => (book.start[r + 1] ?? book.words) - book.wordAt(meta.place);
  const left = part ? tr("chapterLeft", minutesLeft(wordsTo(part.to), best.measure ?? 200)) : "";
  const foot = look.info ? FOOT + insets.bottom : insets.bottom + 8;
  const shared = { book, list, look, ink, font, start, marks, spoken: reader.at, bars: bars ? { top: insets.top + 56, bottom: insets.bottom + 90 } : null, top: insets.top + 14, bottom: foot, onSeen, onTap: () => setBars((v) => !v), onHold: setQuote, api: view };
  return (
    <View style={{ flex: 1, backgroundColor: ink.bg }}>
      {!book.shown.length ? <Note text={tr("emptyBook")} /> : look.mode === "pages" ? <PagesView {...shared} /> : look.mode === "focus" ? <FocusView {...shared} /> : <ScrollBook {...shared} />}
      {look.info && seen ? (
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom, height: FOOT, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, backgroundColor: ink.bg }}>
          <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, color: ink.muted, fontSize: 11 }}>{left}</Text>
          <Text testID="page-info" style={{ color: ink.muted, fontSize: 11 }}>{look.mode === "scroll" ? "" : `${seen.page + 1} / ${seen.pages} · `}{Math.round(meta.percent * 100)}%</Text>
        </View>
      ) : null}
      {bars ? (
        <>
          <View style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
            <TopBar title={meta.title} onBack={() => void open(null)}>
              <IconBtn icon={flag ? "bookmark" : "bookmark-outline"} color={flag ? th.accent : undefined} label={tr(flag ? "delMark" : "addMark")} onPress={toggleFlag} />
              <IconBtn icon="search" label={tr("findHere")} onPress={() => setContents("find")} />
              <IconBtn icon="list" label={tr("chapters")} onPress={() => setContents("chapters")} />
              <IconBtn icon="text" label={tr("view")} onPress={() => setViewOpen(true)} />
            </TopBar>
            <Bar part={meta.percent} />
          </View>
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, gap: 8, padding: 10, paddingBottom: insets.bottom + 10, backgroundColor: th.surface, borderTopWidth: 1, borderTopColor: alpha(th.accent, 0.25) }}>
            <Text numberOfLines={1} style={{ color: th.muted, fontSize: 12, textAlign: "center" }}>{[part?.title, tr("bookLeft", minutesLeft(book.words - book.wordAt(meta.place), best.measure ?? 200))].filter(Boolean).join(" · ")}</Text>
            {speaking ? <VoiceBar sleep={reader.sleep} onSleep={reader.setTimer} onStop={reader.stop} /> : (
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Btn style={{ flex: 1, paddingHorizontal: 6 }} kind="main" icon="volume-high" label={tr("listen")} disabled={!book.words} onPress={listenHere} />
                <Btn style={{ flex: 1, paddingHorizontal: 6 }} icon="flash" label={tr("rsvp")} disabled={!book.words} onPress={() => void open({ name: "rsvp", id })} />
                <IconBtn icon="cut-outline" color={th.accent} label={tr("edit")} onPress={() => void open({ name: "edit", id })} />
                {embedded ? <IconBtn icon="share-outline" color={th.accent} label={tr("toProgram")} onPress={() => void sendToProgram(meta, book.body()).then(() => setNote("sent"), () => setNote("fail"))} /> : null}
              </View>
            )}
          </View>
        </>
      ) : null}
      {bars && !meta.percent && !note && look.mode === "pages" ? <Tip text={tr("pageHint")} /> : null}
      {note ? <Tip text={tr(note)} danger={note === "fail" || note === "noVoice"} /> : null}
      <LookSheet open={viewOpen} onClose={() => setViewOpen(false)} />
      <ContentsSheet open={contents} onClose={(tab) => setContents(tab ?? null)} book={book} meta={meta} onGo={go} onDelete={(m) => patch(id, { marks: marks.filter((x) => x.id !== m) })} />
      <QuoteSheet row={quote} book={book} lang={lang} title={meta.title} onClose={() => setQuote(null)} onSave={save} onListen={listen} />
    </View>
  );
}

function Tip({ text, danger }: { text: string; danger?: boolean }) {
  const th = useTheme();
  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: "absolute", left: 16, right: 16, bottom: 150, alignItems: "center" }}>
      <Text style={{ maxWidth: 460, color: danger ? th.danger : th.text, backgroundColor: th.raised, borderRadius: 14, borderWidth: 1, borderColor: alpha(danger ? th.danger : th.accent, 0.5), overflow: "hidden", padding: 14, fontSize: 14, lineHeight: 20, textAlign: "center" }}>{text}</Text>
    </View>
  );
}

/** Лента: вся книга одним свитком. */
function ScrollBook({ book, list, look, ink, font, start, marks, spoken, top, bottom, onSeen, onTap, onHold, api }: React.ComponentProps<typeof PagesView>) {
  const box = useRef<FlatList<number>>(null);
  const first = useMemo(() => book.row(start), [book]);
  const line = lineOf(font, look);
  const to = (row: number) => box.current?.scrollToIndex({ index: row, animated: false, viewOffset: top + 60 });
  useImperativeHandle(api, () => ({ turn: () => undefined, goto: (p) => to(book.row(p)) }));
  const [shown, setShown] = useState<[number, number]>([first, first]);
  useEffect(() => { if (spoken && (spoken.row < shown[0] || spoken.row > shown[1])) to(spoken.row); }, [spoken]);
  const report = useRef(onSeen);
  report.current = onSeen;
  const seen = useRef(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    const a = viewableItems[0]?.index, b = viewableItems[viewableItems.length - 1]?.index;
    if (a === undefined || a === null || b === undefined || b === null) return;
    setShown([a, b]);
    report.current({ place: { block: book.shown[a]!, word: 0 }, section: sectionAt(list, a), page: 0, pages: 1, last: b === book.shown.length - 1 });
  });
  return (
    <FlatList
      ref={box} testID="scroll" data={book.shown} extraData={[marks, spoken, look, ink, font]} keyExtractor={String} initialScrollIndex={first || undefined}
      onScrollToIndexFailed={(e) => {
        box.current?.scrollToOffset({ offset: e.averageItemLength * e.index, animated: false });
        setTimeout(() => to(e.index), 80);
      }}
      onViewableItemsChanged={seen.current} viewabilityConfig={{ itemVisiblePercentThreshold: 10 }} initialNumToRender={12}
      contentContainerStyle={{ paddingHorizontal: PADS[look.pad], paddingTop: top + 60, paddingBottom: bottom + 90, width: "100%", maxWidth: 760, alignSelf: "center" }}
      renderItem={({ item, index }) => (
        <Pressable onPress={onTap} onLongPress={() => onHold(index)} delayLongPress={480} style={{ marginBottom: line * 0.5 }}>
          <Para text={book.all[item]!} look={look} ink={ink} font={font} line={line} indent={false} marks={marksOf(marks, item)} spoken={spoken?.row === index ? spoken.sent : -1} />
        </Pressable>
      )}
    />
  );
}

export function EditScreen({ id }: { id: string }) {
  const data = useBook(id);
  const body = useReader((s) => (s.text?.id === id ? s.text.body : ""));
  const { open, patch } = useReader.getState();
  const tr = useT();
  const th = useTheme();
  const [found, setFound] = useState<Found | null>(null);
  const [ticks, setTicks] = useState<boolean[]>([]);
  const [busy, setBusy] = useState<{ skip: () => void } | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  if (!data) return <Note busy text={tr("loading")} />;
  const { meta, book } = data;
  const all = book.all.length;
  const setDrop = (drop: BookMeta["drop"]) => {
    const next = new BookText(body, drop);
    patch(id, { drop, words: next.words, percent: next.progress(meta.place) });
  };
  const search = async () => {
    const job = findExtras(body, meta.title);
    setBusy(job);
    setFound(null);
    const f = await job.result;
    if (!alive.current) return;
    const left = f.items.filter((x) => x.ranges.some(([a, b]) => !inRanges(meta.drop, a) || !inRanges(meta.drop, b)));
    setBusy(null);
    setFound({ ...f, items: left });
    setTicks(left.map((x) => x.sure));
  };
  const gone = new BookText(body, []).words - book.words;
  const picked = menu !== null && inRanges(meta.drop, menu);

  return (
    <View style={{ flex: 1, backgroundColor: th.bg }}>
      <TopBar title={tr("editTitle")} onBack={() => void open({ name: "read", id })} />
      <FlatList
        data={book.all}
        keyExtractor={(_, i) => String(i)}
        initialNumToRender={14}
        contentContainerStyle={{ paddingBottom: 30 }}
        ListHeaderComponent={
          <View style={{ padding: 16, gap: 12 }}>
            {busy ? (
              <>
                <Note busy text={tr("aiLooks")} />
                <Btn label={tr("skipAi")} onPress={busy.skip} />
              </>
            ) : <Btn kind="main" icon="sparkles" label={tr("findExtras")} onPress={() => void search()} />}
            {found ? (
              <View style={{ gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: alpha(th.accent, 0.4), backgroundColor: th.surface }}>
                <Text style={{ color: th.muted, fontSize: 13 }}>{found.items.length ? (found.by === "ai" ? tr("byAi", found.agent || "Орион") : tr("byRules")) : tr("clean")}</Text>
                {found.items.map((x, i) => (
                  <Pressable key={i} accessibilityRole="checkbox" accessibilityState={{ checked: !!ticks[i] }} onPress={() => setTicks((v) => v.map((on, k) => (k === i ? !on : on)))} style={{ flexDirection: "row", gap: 10 }}>
                    <Ionicons name={ticks[i] ? "checkbox" : "square-outline"} size={24} color={th.accent} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: th.text, fontSize: 15, fontWeight: "700" }}>{tr(`kind_${x.kind}` as Key)} · {tr("words", x.words)}</Text>
                      <Text numberOfLines={3} style={{ color: th.muted, fontSize: 13 }}>{x.preview}</Text>
                    </View>
                  </Pressable>
                ))}
                {found.items.length ? <Btn kind="main" icon="cut-outline" label={tr("removeSel")} disabled={!ticks.some(Boolean)} onPress={() => { setDrop(merge(meta.drop, found.items.flatMap((x, i) => (ticks[i] ? x.ranges : [])))); setFound(null); }} /> : null}
              </View>
            ) : null}
            {gone > 0 ? (
              <View style={[st.wrap, { alignItems: "center" }]}>
                <Text style={{ color: th.second, fontSize: 14, fontWeight: "700", flexGrow: 1 }}>{tr("removed", gone.toLocaleString())}</Text>
                <Btn icon="arrow-undo" label={tr("restore")} onPress={() => setDrop([])} />
              </View>
            ) : null}
            <Text style={{ color: th.muted, fontSize: 13 }}>{tr("editHint")}</Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const off = inRanges(meta.drop, index);
          return (
            <Pressable accessibilityRole="button" onPress={() => setMenu(index)} style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 8, borderLeftWidth: 4, borderLeftColor: off ? th.danger : "transparent", backgroundColor: pressed ? alpha(th.accent, 0.12) : "transparent" })}>
              <Text numberOfLines={4} style={{ color: off ? th.muted : th.text, fontSize: 15, lineHeight: 22, textDecorationLine: off ? "line-through" : "none" }}>{item}</Text>
            </Pressable>
          );
        }}
      />
      <Sheet open={menu !== null} title={menu !== null ? book.all[menu]!.slice(0, 60) : ""} onClose={() => setMenu(null)}>
        <View style={{ padding: 16, gap: 10 }}>
          <Btn kind="main" label={tr(picked ? "back" : "one")} onPress={() => { setDrop(toggleBlock(meta.drop, menu!)); setMenu(null); }} />
          {menu ? <Btn label={tr("before")} onPress={() => { setDrop(merge(meta.drop, [[0, menu - 1]])); setMenu(null); }} /> : null}
          {menu !== null && menu < all - 1 ? <Btn label={tr("after")} onPress={() => { setDrop(merge(meta.drop, pack(Array.from({ length: all - menu - 1 }, (_, k) => menu + 1 + k)))); setMenu(null); }} /> : null}
        </View>
      </Sheet>
    </View>
  );
}

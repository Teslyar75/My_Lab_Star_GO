/** Чтение книги и её подготовка к скорочтению. */
import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookText, inRanges, merge, pack, toggleBlock } from "../bookModel";
import type { Key } from "../i18n";
import { findExtras, useReader, type BookMeta, type Found } from "../store";
import { alpha } from "../themes";
import { Bar, Btn, IconBtn, Note, st, TopBar, useT, useTheme } from "./kit";
import { sendToProgram, Sheet } from "./tabs";

const CHAPTER = /^\s*(глава|часть|книга|пролог|эпилог|розділ|частина|епілог|chapter|part|book|prologue|epilogue|kapitel|teil|buch|chapitre|partie|cap[ií]tulo|parte|capitolo)(?:[^a-zа-яё]|$)/i;
const isHead = (s: string) => s.length < 70 && (CHAPTER.test(s) || /^[IVXLC]{1,7}\.?$/.test(s));

export function useBook(id: string): { meta: BookMeta; book: BookText } | null {
  const meta = useReader((s) => s.books.find((b) => b.id === id));
  const text = useReader((s) => (s.text?.id === id ? s.text.body : null));
  const drop = meta?.drop;
  const book = useMemo(() => (text !== null && drop ? new BookText(text, drop) : null), [text, drop]);
  return meta && book ? { meta, book } : null;
}

export function ReadScreen({ id }: { id: string }) {
  const data = useBook(id);
  const { open, patch, set, font, embedded } = useReader();
  const tr = useT();
  const th = useTheme();
  const bottom = useSafeAreaInsets().bottom;
  const list = useRef<FlatList<number>>(null);
  const [chapters, setChapters] = useState(false);
  const [note, setNote] = useState<Key | null>(null);
  const live = useRef(data);
  live.current = data;
  const first = useMemo(() => (data ? data.book.row(data.meta.place) : 0), [data?.book]);
  const seen = useRef(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    const d = live.current;
    const row = viewableItems[0]?.index;
    if (!d || row === undefined || row === null) return;
    const block = d.book.shown[row]!;
    if (block === d.meta.place.block) return;
    const last = viewableItems[viewableItems.length - 1]?.index === d.book.shown.length - 1;
    patch(d.meta.id, { place: { block, word: 0 }, percent: last ? 1 : d.book.progress({ block, word: 0 }) });
  });
  const heads = useMemo(() => data?.book.shown.flatMap((b, row) => (isHead(data.book.all[b]!) ? [{ row, text: data.book.all[b]! }] : [])) ?? [], [data?.book]);
  if (!data) return <Note busy text={tr("loading")} />;
  const { meta, book } = data;
  const jump = (row: number) => {
    setChapters(false);
    patch(id, { place: { block: book.shown[row] ?? 0, word: 0 }, percent: book.progress({ block: book.shown[row] ?? 0, word: 0 }) });
    list.current?.scrollToIndex({ index: row, animated: false });
  };

  return (
    <View style={{ flex: 1, backgroundColor: th.bg }}>
      <TopBar title={meta.title} onBack={() => void open(null)}>
        <IconBtn icon="remove-circle-outline" label={tr("smaller")} onPress={() => set({ font: Math.max(13, font - 1) })} />
        <IconBtn icon="add-circle-outline" label={tr("bigger")} onPress={() => set({ font: Math.min(32, font + 1) })} />
        <IconBtn icon="list" label={tr("chapters")} onPress={() => setChapters(true)} />
      </TopBar>
      <Bar part={meta.percent} />
      {book.shown.length ? (
        <FlatList
          ref={list}
          data={book.shown}
          keyExtractor={String}
          initialScrollIndex={first || undefined}
          onScrollToIndexFailed={(e) => {
            list.current?.scrollToOffset({ offset: e.averageItemLength * e.index, animated: false });
            setTimeout(() => list.current?.scrollToIndex({ index: e.index, animated: false }), 80);
          }}
          onViewableItemsChanged={seen.current}
          viewabilityConfig={{ itemVisiblePercentThreshold: 10 }}
          initialNumToRender={12}
          contentContainerStyle={{ padding: 18, paddingBottom: 40 }}
          renderItem={({ item }) => {
            const s = book.all[item]!;
            const head = isHead(s);
            return <Text selectable style={{ color: head ? th.accent : th.text, fontSize: head ? font + 3 : font, lineHeight: (head ? font + 3 : font) * 1.55, fontWeight: head ? "800" : "400", marginBottom: font * 0.8, marginTop: head ? font : 0 }}>{s}</Text>;
          }}
        />
      ) : <Note text={tr("emptyBook")} />}
      {note ? <Note text={tr(note)} danger={note === "fail"} /> : null}
      <View style={{ flexDirection: "row", gap: 8, padding: 10, paddingBottom: bottom + 10, backgroundColor: th.surface, borderTopWidth: 1, borderTopColor: alpha(th.accent, 0.25) }}>
        <Btn style={{ flex: 1 }} kind="main" icon="flash" label={tr("rsvp")} disabled={!book.words} onPress={() => void open({ name: "rsvp", id })} />
        <Btn style={{ flex: 1 }} icon="cut-outline" label={tr("edit")} onPress={() => void open({ name: "edit", id })} />
        {embedded ? <IconBtn icon="share-outline" color={th.accent} label={tr("toProgram")} onPress={() => void sendToProgram(meta, book.body()).then(() => setNote("sent"), () => setNote("fail"))} /> : null}
      </View>
      <Sheet open={chapters} title={tr("chapters")} onClose={() => setChapters(false)}>
        <FlatList data={[{ row: 0, text: tr("start") }, ...heads.filter((h) => h.row > 0)]} keyExtractor={(h) => String(h.row)} renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => jump(item.row)} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
            <Text style={{ color: th.text, fontSize: 15 }}>{item.text}</Text>
          </Pressable>
        )} />
      </Sheet>
    </View>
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

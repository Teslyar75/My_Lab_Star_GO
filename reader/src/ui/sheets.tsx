/** Окна открытой книги: вид страницы, содержание с закладками и поиском, цитата, чтение вслух. */
import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useDeferredValue, useMemo, useState } from "react";
import { FlatList, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from "react-native";
import type { BookText, Place } from "../bookModel";
import type { Key } from "../i18n";
import { findIn, isHead } from "../pages";
import { FACES, faceOf, inkOf, MARKS, MODES, PAPERS, tint } from "../paper";
import { sentences } from "../sentences";
import { useReader, type BookMeta, type Mark } from "../store";
import { alpha } from "../themes";
import { wordsOf } from "../translate";
import { useWords } from "../useWords";
import type { Sleep } from "../voice";
import { Btn, IconBtn, Note, st, useT, useTheme, type IconName } from "./kit";
import { Sheet } from "./tabs";

const MODE_ICON: Record<(typeof MODES)[number], IconName> = { pages: "book-outline", scroll: "reorder-four-outline", focus: "scan-outline" };
export const FONT = { min: 13, max: 32 };

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const th = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={{ color: th.muted, fontSize: 13, fontWeight: "700" }}>{title}</Text>
      <View style={[st.wrap, { alignItems: "center" }]}>{children}</View>
    </View>
  );
}

/** «Аа»: режим, бумага, шрифт и воздух. Книга под окном меняется сразу. */
export function LookSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const tr = useT();
  const th = useTheme();
  const { look, setLook, font, set } = useReader();
  return (
    <Sheet open={open} title={tr("view")} onClose={onClose}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 18 }}>
        <Group title={tr("mode")}>{MODES.map((m) => <Btn key={m} icon={MODE_ICON[m]} label={tr(`mode_${m}`)} on={look.mode === m} onPress={() => setLook({ mode: m })} />)}</Group>
        <Group title={tr("paper")}>
          {PAPERS.map((p) => {
            const ink = inkOf(p, th);
            const on = look.paper === p;
            return (
              <Pressable key={p} accessibilityRole="button" accessibilityLabel={tr(`paper_${p}`)} accessibilityState={{ selected: on }} onPress={() => setLook({ paper: p })}
                style={{ width: 60, height: 60, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: ink.bg, borderWidth: on ? 3 : 1, borderColor: on ? th.accent : alpha(th.muted, 0.6) }}>
                <Text style={{ color: ink.text, fontSize: 19, fontWeight: "800" }}>Аа</Text>
                <Text numberOfLines={1} style={{ color: ink.muted, fontSize: 10, maxWidth: 54 }}>{tr(`paper_${p}`)}</Text>
              </Pressable>
            );
          })}
        </Group>
        <Group title={tr("face")}>
          {FACES.map((f) => (
            <Pressable key={f} accessibilityRole="button" accessibilityState={{ selected: look.face === f }} onPress={() => setLook({ face: f })} style={[st.btn, { borderColor: th.accent, backgroundColor: look.face === f ? th.accent : "transparent" }]}>
              <Text style={{ color: look.face === f ? th.bg : th.accent, fontSize: 16, fontFamily: faceOf(f) }}>{tr(`face_${f}`)}</Text>
            </Pressable>
          ))}
        </Group>
        <Group title={tr("size")}>
          <IconBtn icon="remove-circle-outline" size={30} color={th.accent} label={tr("smaller")} onPress={() => set({ font: Math.max(FONT.min, font - 1) })} />
          <Text style={{ color: th.text, fontSize: 18, fontWeight: "800", minWidth: 30, textAlign: "center" }}>{font}</Text>
          <IconBtn icon="add-circle-outline" size={30} color={th.accent} label={tr("bigger")} onPress={() => set({ font: Math.min(FONT.max, font + 1) })} />
        </Group>
        {(["gap", "pad"] as const).map((k) => (
          <Group key={k} title={tr(k)}>{([0, 1, 2] as const).map((n) => <Btn key={n} label={tr(`g${n}` as Key)} on={look[k] === n} onPress={() => setLook({ [k]: n })} />)}</Group>
        ))}
        <View style={st.wrap}>
          <Btn icon="text" label={tr("bold")} on={look.bold} onPress={() => setLook({ bold: !look.bold })} />
          <Btn icon="document-text-outline" label={tr("info")} on={look.info} onPress={() => setLook({ info: !look.info })} />
        </View>
      </ScrollView>
    </Sheet>
  );
}

type Tab = "chapters" | "marks" | "find";
export function ContentsSheet({ open, onClose, book, meta, onGo, onDelete }: {
  open: Tab | null; onClose: (tab?: Tab) => void; book: BookText; meta: BookMeta; onGo: (p: Place) => void; onDelete: (id: string) => void;
}) {
  const tr = useT();
  const th = useTheme();
  const [q, setQ] = useState("");
  const late = useDeferredValue(q);
  const heads = useMemo(() => book.shown.flatMap((b, row) => (isHead(book.all[b]!) ? [{ row, text: book.all[b]! }] : [])), [book]);
  const found = useMemo(() => (open === "find" ? findIn(book, late) : []), [book, late, open]);
  const marks = [...(meta.marks ?? [])].sort((a, b) => a.block - b.block || a.from - b.from);
  const now = book.row(meta.place);
  const current = heads.filter((h) => h.row <= now).at(-1)?.row ?? 0;
  const line = { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: alpha(th.muted, 0.2) } as const;
  return (
    <Sheet open={open !== null} title={tr(open === "find" ? "findHere" : open === "marks" ? "marks" : "chapters")} onClose={() => onClose()}>
      <View style={[st.wrap, { paddingHorizontal: 16, paddingBottom: 10 }]}>
        <Btn icon="list" label={tr("chapters")} on={open === "chapters"} onPress={() => onClose("chapters")} />
        <Btn icon="bookmark-outline" label={tr("marks")} on={open === "marks"} onPress={() => onClose("marks")} />
        <Btn icon="search" label={tr("find")} on={open === "find"} onPress={() => onClose("find")} />
      </View>
      {open === "chapters" ? (
        <FlatList data={heads[0]?.row === 0 ? heads : [{ row: 0, text: tr("start") }, ...heads]} keyExtractor={(h) => String(h.row)} renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => onGo({ block: book.shown[item.row] ?? 0, word: 0 })} style={line}>
            <Text style={{ color: item.row === current ? th.accent : th.text, fontSize: 15, fontWeight: item.row === current ? "800" : "400" }}>{item.text}</Text>
          </Pressable>
        )} />
      ) : open === "marks" ? (
        <FlatList data={marks} keyExtractor={(m) => m.id} ListEmptyComponent={<Note text={tr("noMarks")} />} renderItem={({ item: m }) => (
          <View style={[line, { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 }]}>
            <Pressable accessibilityRole="button" onPress={() => onGo({ block: m.block, word: 0 })} style={{ flex: 1, minWidth: 0, borderLeftWidth: 4, borderLeftColor: m.to < m.from ? th.accent : MARKS[m.color] ?? MARKS[0], paddingLeft: 10, paddingVertical: 6 }}>
              <Text numberOfLines={m.to < m.from ? 2 : 5} style={{ color: th.text, fontSize: 15, lineHeight: 21 }}>{m.text}</Text>
              {m.note ? <Text style={{ color: th.second, fontSize: 13, marginTop: 4 }}>{m.note}</Text> : null}
            </Pressable>
            <IconBtn icon="trash-outline" size={19} color={th.muted} label={tr("delMark")} onPress={() => onDelete(m.id)} />
          </View>
        )} />
      ) : (
        <>
          <TextInput accessibilityLabel={tr("findHere")} placeholder={tr("findHere")} placeholderTextColor={th.muted} value={q} onChangeText={setQ} autoCorrect={false} autoFocus={Platform.OS === "web"}
            style={[st.input, { marginHorizontal: 16, marginBottom: 6, color: th.text, borderColor: alpha(th.accent, 0.45) }]} />
          <FlatList data={found} keyExtractor={(f) => String(f.row)} keyboardShouldPersistTaps="handled" ListEmptyComponent={late.trim().length > 1 ? <Note text={tr("notFound")} /> : undefined} renderItem={({ item }) => (
            <Pressable accessibilityRole="button" onPress={() => onGo({ block: book.shown[item.row]!, word: 0 })} style={line}>
              <Text style={{ color: th.text, fontSize: 15, lineHeight: 21 }}>{item.before}<Text style={{ color: th.accent, fontWeight: "800" }}>{item.match}</Text>{item.after}</Text>
            </Pressable>
          )} />
        </>
      )}
    </Sheet>
  );
}

/** Абзац под пальцем: выбрать предложения, цвет, заметку; поставить закладку, поделиться, слушать отсюда. */
export function QuoteSheet({ row, book, lang, onClose, onSave, onListen, title }: {
  row: number | null; book: BookText; lang: string; onClose: () => void; onSave: (m: Omit<Mark, "id" | "at">) => void; onListen: (row: number, sent: number) => void; title: string;
}) {
  return row === null ? null : <Quote key={row} row={row} book={book} lang={lang} onClose={onClose} onSave={onSave} onListen={onListen} title={title} />;
}
function Quote({ row, book, lang, onClose, onSave, onListen, title }: React.ComponentProps<typeof QuoteSheet> & { row: number }) {
  const tr = useT();
  const th = useTheme();
  const block = book.shown[row]!;
  const list = useMemo(() => sentences(book.all[block]!), [book, block]);
  const [range, setRange] = useState<[number, number]>([0, list.length - 1]);
  const [color, setColor] = useState(0);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const dict = useWords(book.all[block]!, lang);
  const [word, setWord] = useState<string | null>(null);         // не null — касание переводит слово, а не отмечает фразу
  const ask = (w: string) => { setWord(w); dict?.want([w]); };
  const text = list.slice(range[0], range[1] + 1).join("").trim();
  // Отмеченное — всегда сплошной кусок: первое касание начинает заново, второе продлевает.
  const pick = (i: number) => setRange(([a, b]) => (a === b && i !== a ? [Math.min(a, i), Math.max(a, i)] : [i, i]));
  const share = async () => {
    const message = `«${text}»\n${title}`;
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    try {
      if (Platform.OS === "web" && typeof nav?.share !== "function") { await nav?.clipboard.writeText(message); setCopied(true); } else await Share.share({ message });
    } catch {
      /* передумали */
    }
  };
  return (
    <Sheet open title={tr("quote")} onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 12 }}>
        {dict ? <Btn icon="language" label={tr("wordTr")} on={word !== null} onPress={() => setWord(word === null ? "" : null)} /> : null}
        <Text style={{ color: th.muted, fontSize: 13 }}>{tr(word === null ? "quoteHint" : "tapWord")}</Text>
        {word ? <Text testID="word-tr" accessibilityLiveRegion="polite" style={{ color: th.text, fontSize: 17, lineHeight: 24 }}><Text style={{ color: th.accent, fontWeight: "800" }}>{word}</Text> — {dict?.get(word) || (dict?.failed || dict?.get(word) === "" ? tr("noTr") : "…")}</Text> : null}
        <View style={{ gap: 4 }}>
          {list.map((s, i) => {
            const on = i >= range[0] && i <= range[1];
            return (
              <Pressable key={i} accessibilityRole="checkbox" accessibilityState={{ checked: on }} disabled={word !== null} onPress={() => pick(i)} style={{ borderRadius: 8, padding: 8, backgroundColor: on ? tint(color) : "transparent" }}>
                <Text style={{ color: th.text, fontSize: word === null ? 15 : 18, lineHeight: word === null ? 21 : 32 }}>
                  {word === null ? s.trim() : wordsOf(s.trim()).map((p, k) => (k % 2 ? <Text key={k} accessibilityRole="button" onPress={() => ask(p)} style={p === word ? { color: th.accent, fontWeight: "800" } : undefined}>{p}</Text> : p))}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: "row", gap: 12 }}>
          {MARKS.map((c, i) => (
            <Pressable key={c} accessibilityRole="button" accessibilityLabel={`${tr("quote")} ${i + 1}`} accessibilityState={{ selected: color === i }} onPress={() => setColor(i)}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c, alignItems: "center", justifyContent: "center", borderWidth: color === i ? 3 : 0, borderColor: th.text }}>
              {color === i ? <Ionicons name="checkmark" size={20} color="#111" /> : null}
            </Pressable>
          ))}
        </View>
        <TextInput accessibilityLabel={tr("note")} placeholder={tr("note")} placeholderTextColor={th.muted} value={note} onChangeText={setNote} multiline style={[st.input, { color: th.text, borderColor: alpha(th.accent, 0.45) }]} />
        <Btn kind="main" icon="color-fill-outline" label={tr("save")} onPress={() => onSave({ block, from: range[0], to: range[1], color, note: note.trim(), text })} />
        <View style={st.wrap}>
          <Btn icon="bookmark-outline" label={tr("addMark")} onPress={() => onSave({ block, from: 0, to: -1, color: 0, note: note.trim(), text: list[0]!.trim().slice(0, 140) })} />
          <Btn icon="share-social-outline" label={tr(copied ? "copied" : "copy")} onPress={() => void share()} />
          <Btn icon="volume-high-outline" label={tr("readHere")} onPress={() => onListen(row, range[0])} />
        </View>
      </ScrollView>
    </Sheet>
  );
}

/** Полоса чтения вслух: темп и таймер сна. */
export function VoiceBar({ sleep, onSleep, onStop }: { sleep: Sleep; onSleep: (v: Sleep) => void; onStop: () => void }) {
  const tr = useT();
  const th = useTheme();
  const { voice, set } = useReader();
  const step = (d: number) => set({ voice: Math.round(Math.min(2, Math.max(0.5, voice + d)) * 10) / 10 });
  const next: Record<string, Sleep> = { null: 15, "15": 30, "30": 60, "60": "end", end: null };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Btn kind="main" icon="stop" label={tr("stopListen")} onPress={onStop} />
      <IconBtn icon="remove" label={`${tr("voiceSpeed")} −`} onPress={() => step(-0.1)} />
      <Text accessibilityLabel={`${tr("voiceSpeed")} ${voice}`} style={{ color: th.text, fontSize: 14, fontWeight: "700", minWidth: 34, textAlign: "center" }}>{voice.toFixed(1)}×</Text>
      <IconBtn icon="add" label={`${tr("voiceSpeed")} +`} onPress={() => step(0.1)} />
      <Pressable accessibilityRole="button" accessibilityLabel={tr("sleep")} onPress={() => onSleep(next[String(sleep)] ?? null)} style={{ flex: 1, minWidth: 0, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 5 }}>
        <Ionicons name={sleep === null ? "moon-outline" : "moon"} size={18} color={th.accent} />
        <Text numberOfLines={2} style={{ color: th.accent, fontSize: 13, fontWeight: "700", flexShrink: 1 }}>{sleep === null ? tr("off") : sleep === "end" ? tr("toEnd") : tr("min", sleep)}</Text>
      </Pressable>
    </View>
  );
}

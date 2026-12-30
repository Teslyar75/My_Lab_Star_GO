/** Полотно книги: абзац, листание по страницам и «Фокус». Настройки вида — src/paper.ts, расчёты — src/pages.ts. */
import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, PanResponder, PixelRatio, Platform, Pressable, ScrollView, Text, View, type GestureResponderEvent } from "react-native";
import type { BookText, Place } from "../bookModel";
import { isHead, pageCount, pageOf, partIn, placeIn, sectionAt, topOf, type Section, type Spot } from "../pages";
import { faceOf, GAPS, PADS, tint, type Look } from "../paper";
import { bionic, sentences } from "../sentences";
import type { Mark } from "../store";
import type { Spoken } from "../voice";

export type Ink = { bg: string; text: string; muted: string; accent: string };
export type Turner = { turn: (dir: 1 | -1) => void; goto: (place: Place) => void };
export type Seen = { place: Place; section: number; page: number; pages: number; last: boolean };
export const FOOT = 26;
const web = Platform.OS === "web";

/** Высота строки в целых точках экрана: иначе к концу раздела строки разъехались бы со страницами. */
export const lineOf = (font: number, look: Look): number => PixelRatio.roundToNearestPixel(Math.round(font * GAPS[look.gap]));

type ParaProps = { text: string; look: Look; ink: Ink; font: number; line: number; marks?: Mark[]; spoken: number; indent: boolean; onSpot?: (s: Spot) => void };
/** Абзац. Цвет цитат и читаемое вслух предложение — фоном, опорные буквы — жирным. */
export const Para = React.memo(function Para({ text, look, ink, font, line, marks, spoken, indent, onSpot }: ParaProps) {
  const head = isHead(text);
  const plain = !marks?.length && spoken < 0;
  const inner = (s: string) => (look.bold && !head ? bionic(s).map((x, i) => (i % 2 ? <Text key={i} style={{ fontWeight: "800" }}>{x}</Text> : x)) : s);
  const quoted = (i: number) => marks?.find((m) => i >= m.from && i <= m.to);
  return (
    <Text
      allowFontScaling={false}
      onLayout={onSpot && ((e) => onSpot({ y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }))}
      style={{
        color: head ? ink.accent : ink.text, fontFamily: faceOf(look.face), fontSize: head ? Math.min(font + 3, line * 0.8) : font, lineHeight: line,
        fontWeight: head ? "800" : "400", marginTop: head ? line : 0, marginBottom: head ? line : 0, textAlign: "left",
      }}
    >
      {indent && !head ? "\u2003" : ""}
      {plain ? inner(text) : sentences(text).map((s, i) => {
        const m = quoted(i);
        const bg = i === spoken ? ink.accent + "44" : m ? tint(m.color) : undefined;
        return <Text key={i} style={bg ? { backgroundColor: bg } : undefined}>{inner(s)}</Text>;
      })}
    </Text>
  );
});

type ViewProps = {
  book: BookText; list: Section[]; look: Look; ink: Ink; font: number; start: Place; marks: Mark[]; spoken: Spoken | null;
  /** Высота показанных панелей сверху и снизу; null — на экране только книга. */
  bars: { top: number; bottom: number } | null;
  top: number; bottom: number; onSeen: (s: Seen) => void; onTap: () => void; onHold: (row: number) => void; api: React.Ref<Turner>;
};

export const marksOf = (marks: Mark[], block: number) => {
  const own = marks.filter((m) => m.block === block && m.to >= m.from);
  return own.length ? own : undefined;
};
/** Доля абзаца до предложения. */
const partOf = (text: string, sent: number): number =>
  sent ? sentences(text).slice(0, sent).join("").length / Math.max(1, text.length) : 0;

/** Клавиши и колесо: в окне программы и в браузере книгу листают и так. */
export function useKeys(turn: (dir: 1 | -1) => void, wheel: boolean) {
  const go = useRef(turn);
  go.current = turn;
  useEffect(() => {
    if (!web) return;
    let quiet = 0;
    const key = (e: KeyboardEvent) => {
      if (/^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement | null)?.tagName ?? "")) return;
      const dir = ["ArrowRight", "PageDown", " "].includes(e.key) ? 1 : ["ArrowLeft", "PageUp"].includes(e.key) ? -1 : 0;
      if (dir) { e.preventDefault(); go.current(dir); }
    };
    const roll = (e: WheelEvent) => {
      const now = Date.now();
      if (Math.abs(e.deltaY) < 8 || now < quiet || (e.target as HTMLElement | null)?.closest?.("[aria-modal]")) return;
      quiet = now + 260;                        // одно движение колеса — одна страница
      go.current(e.deltaY > 0 ? 1 : -1);
    };
    window.addEventListener("keydown", key);
    if (wheel) window.addEventListener("wheel", roll, { passive: true });
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("wheel", roll); };
  }, [wheel]);
}

export function PagesView({ book, list, look, ink, font, start, marks, spoken, bars, top, bottom, onSeen, onTap, onHold, api }: ViewProps) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [sec, setSec] = useState(() => sectionAt(list, book.row(start)));
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(0);        // 0 — раздел ещё не измерен
  const target = useRef<{ row: number; part: number } | "end">({ row: book.row(start), part: partIn(book.all[start.block] ?? "", start.word) });
  const spots = useRef<Spot[]>([]);
  const total = useRef(0);
  const here = useRef(start);
  const x = useRef(new Animated.Value(0)).current;
  const calm = useRef(false);
  useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then((v) => { calm.current = v; }); }, []);

  const line = lineOf(font, look);
  const pad = PADS[look.pad];
  const cols = box.w >= 820 ? 2 : 1;            // широкий экран — разворот, как у бумажной книги
  const gutter = cols === 2 ? pad * 2 : 0;
  const width = Math.floor((box.w - pad * 2 - gutter) / cols);
  const view = Math.max(line, Math.floor((box.h - top - bottom) / line) * line);
  // Панели не режут строки: страница сдвинута под шапку, а вниз влезает целое число строк.
  const head = bars ? bars.top + 10 : top;
  const shown = bars ? Math.max(line, Math.min(view, Math.floor((box.h - head - bars.bottom - 6) / line) * line)) : view;
  const part = list[Math.min(sec, list.length - 1)]!;
  const rows = useMemo(() => Array.from({ length: part.to - part.from + 1 }, (_, i) => part.from + i), [part]);
  const key = `${sec}:${width}:${font}:${look.gap}:${look.face}:${look.bold}:${rows.length}`;

  // Размер, шрифт или раздел изменились: меряем заново и возвращаемся к тому же месту.
  const measured = useRef("");
  if (measured.current !== key) {
    measured.current = key;
    spots.current = [];
    total.current = 0;
  }
  const settle = (from: string) => {
    if (from !== measured.current || !total.current) return;
    for (let i = 0; i < rows.length; i += 1) if (!spots.current[i]) return;
    const n = pageCount(total.current, view);
    const t = target.current;
    let p = n - 1;
    if (t !== "end") {
      const s = spots.current[Math.max(0, Math.min(rows.length - 1, t.row - part.from))]!;
      p = Math.min(n - 1, pageOf(s, t.part, line, view));
    }
    setPages(n);
    setPage(p - (p % cols));
  };
  const lastKey = useRef(key);
  useEffect(() => {
    if (lastKey.current === key) return;
    const sameSection = lastKey.current.split(":")[0] === String(sec);
    lastKey.current = key;
    if (sameSection) target.current = { row: book.row(here.current), part: partIn(book.all[here.current.block] ?? "", here.current.word) };
    setPages(0);
    settle(key);
  }, [key]);
  useEffect(() => { if (pages) { target.current = { row: book.row(here.current), part: partIn(book.all[here.current.block] ?? "", here.current.word) }; settle(key); } }, [view]);

  useEffect(() => {
    if (!pages) return;
    const t = topOf(spots.current, page, view);
    const block = book.shown[rows[t.index]!]!;
    here.current = placeIn(block, book.all[block]!, t.part);
    onSeen({ place: here.current, section: sec, page, pages, last: sec === list.length - 1 && page + cols >= pages });
  }, [page, pages, sec, view]);

  const jump = (row: number, p: number) => {
    const s = sectionAt(list, row);
    target.current = { row, part: p };
    if (s !== sec) { setPages(0); setSec(s); } else settle(key);
  };
  const flip = (dir: 1 | -1) => {
    const next = page + dir * cols;
    if (next >= 0 && next < pages) { setPage(next); return true; }
    if (sec + dir < 0 || sec + dir >= list.length) return false;
    target.current = dir > 0 ? { row: list[sec + 1]!.from, part: 0 } : "end";
    setPages(0);
    setSec(sec + dir);
    return true;
  };
  const busy = useRef(false);
  const turn = (dir: 1 | -1) => {
    if (!pages || busy.current) return;
    if (bars) { onTap(); return; }              // под панелью ещё есть строки: сначала показываем их
    const edge = page + dir * cols < 0 ? sec === 0 : page + dir * cols >= pages && sec === list.length - 1;
    if (edge) { Animated.spring(x, { toValue: 0, useNativeDriver: !web }).start(); return; }
    if (calm.current) { x.setValue(0); flip(dir); return; }
    busy.current = true;
    Animated.timing(x, { toValue: -dir * box.w * 0.3, duration: 90, useNativeDriver: !web }).start(() => {
      flip(dir);
      x.setValue(dir * box.w * 0.22);
      Animated.timing(x, { toValue: 0, duration: 130, useNativeDriver: !web }).start(() => { busy.current = false; });
    });
  };
  useImperativeHandle(api, () => ({ turn, goto: (p) => jump(book.row(p), partIn(book.all[p.block] ?? "", p.word)) }));
  useKeys(turn, true);

  // Голос ушёл со страницы — листаем за ним.
  useEffect(() => {
    if (!spoken || !pages) return;
    const p = partOf(book.all[book.shown[spoken.row]!]!, spoken.sent);
    if (spoken.row < part.from || spoken.row > part.to) { jump(spoken.row, p); return; }
    const to = Math.min(pages - 1, pageOf(spots.current[spoken.row - part.from]!, p, line, view));
    if (to < page || to >= page + cols) setPage(to - (to % cols));
  }, [spoken, pages]);

  const rowAt = (px: number, py: number): number => {
    const col = cols === 2 && px > box.w / 2 ? 1 : 0;
    const y = page * view + col * shown + Math.max(0, Math.min(view - 1, py - head));
    const i = spots.current.findIndex((s) => y < s.y + s.h + line);
    return rows[i < 0 ? rows.length - 1 : i]!;
  };
  const live = useRef({ turn, rowAt, onTap, onHold, w: box.w, bars });
  live.current = { turn, rowAt, onTap, onHold, w: box.w, bars };
  const pan = useMemo(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let held = false, moved = false;
    const at = (e: GestureResponderEvent) => [e.nativeEvent.pageX, e.nativeEvent.pageY] as const;
    const end = () => clearTimeout(timer);
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        const [px, py] = at(e);
        held = moved = false;
        end();
        timer = setTimeout(() => { held = true; live.current.onHold(live.current.rowAt(px, py)); }, 480);
      },
      onPanResponderMove: (_e, g) => {
        if (Math.abs(g.dx) + Math.abs(g.dy) < 10) return;
        moved = true;
        end();
        if (!held && !busy.current && !live.current.bars) x.setValue(g.dx * 0.6);
      },
      onPanResponderRelease: (e, g) => {
        end();
        if (held) return;
        if (moved) {
          if (Math.abs(g.dx) > 40 && Math.abs(g.dx) > Math.abs(g.dy)) live.current.turn(g.dx < 0 ? 1 : -1);
          else Animated.spring(x, { toValue: 0, useNativeDriver: !web }).start();
          return;
        }
        const part = at(e)[0] / Math.max(1, live.current.w);
        if (part < 0.28) live.current.turn(-1);
        else if (part > 0.72) live.current.turn(1);
        else live.current.onTap();
      },
      onPanResponderTerminate: () => { end(); Animated.spring(x, { toValue: 0, useNativeDriver: !web }).start(); },
    });
  }, []);

  const column = (col: number) => (
    <View key={`${key}:${col}`} style={{ width, height: shown, overflow: "hidden" }}>
      <View onLayout={col ? undefined : (e) => { total.current = e.nativeEvent.layout.height; settle(key); }}
        style={{ position: "absolute", left: 0, right: 0, top: 0, transform: [{ translateY: -(page * view + col * shown) }], opacity: pages && page + col < pages ? 1 : 0 }}>
        {rows.map((row, i) => (
          <Para key={row} text={book.all[book.shown[row]!]!} look={look} ink={ink} font={font} line={line} indent
            marks={marksOf(marks, book.shown[row]!)} spoken={spoken?.row === row ? spoken.sent : -1}
            onSpot={col ? undefined : (s) => { spots.current[i] = s; settle(key); }} />
        ))}
      </View>
    </View>
  );
  return (
    <View style={{ flex: 1, overflow: "hidden", ...(web ? ({ touchAction: "none", userSelect: "none", cursor: "default" } as object) : null) }} testID="pages"
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} {...pan.panHandlers}>
      {box.w ? (
        <Animated.View style={{ flexDirection: "row", gap: gutter, paddingHorizontal: pad, paddingTop: head, transform: [{ translateX: x }] }}>
          {Array.from({ length: cols }, (_, c) => column(c))}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** «Фокус»: один абзац посередине, соседние едва видны. */
export function FocusView({ book, list, look, ink, font, start, marks, spoken, top, bottom, onSeen, onTap, onHold, api }: ViewProps) {
  const [row, setRow] = useState(() => book.row(start));
  const [w, setW] = useState(0);
  const line = lineOf(font + 2, look);
  const last = book.shown.length - 1;
  const turn = (dir: 1 | -1) => setRow((r) => Math.max(0, Math.min(last, r + dir)));
  useImperativeHandle(api, () => ({ turn, goto: (p) => setRow(book.row(p)) }));
  useKeys(turn, false);
  useEffect(() => { if (spoken) setRow(spoken.row); }, [spoken]);
  useEffect(() => {
    const section = sectionAt(list, row), s = list[section]!;
    onSeen({ place: { block: book.shown[row]!, word: 0 }, section, page: row - s.from, pages: s.to - s.from + 1, last: row === last });
  }, [row]);
  const near = (r: number) => (r < 0 || r > last ? null : (
    <Text allowFontScaling={false} numberOfLines={2} style={{ color: ink.muted, opacity: 0.45, fontFamily: faceOf(look.face), fontSize: font * 0.85, lineHeight: line * 0.85 }}>{book.all[book.shown[r]!]}</Text>
  ));
  return (
    <ScrollView key={row} testID="focus" onLayout={(e) => setW(e.nativeEvent.layout.width)}
      contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingTop: top, paddingBottom: bottom, width: "100%", maxWidth: 720, alignSelf: "center" }}>
      <Pressable
        onLongPress={() => onHold(row)} delayLongPress={480}
        onPress={(e) => { const part = e.nativeEvent.pageX / Math.max(1, w); if (part < 0.28) turn(-1); else if (part > 0.72) turn(1); else onTap(); }}
        style={{ gap: line, paddingHorizontal: PADS[look.pad], paddingVertical: line, minHeight: "100%", justifyContent: "center" }}
      >
        {near(row - 1)}
        <Para text={book.all[book.shown[row]!]!} look={look} ink={ink} font={font + 2} line={line} indent={false} marks={marksOf(marks, book.shown[row]!)} spoken={spoken?.row === row ? spoken.sent : -1} />
        {near(row + 1)}
      </Pressable>
    </ScrollView>
  );
}

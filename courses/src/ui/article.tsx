import React, { useCallback, useMemo, useRef } from "react";
import { Platform, ScrollView, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BOOK } from "../book";
import { key, name, type Place } from "../content";
import { parse, type Span } from "../markdown";
import { FONT, useCourses } from "../store";
import { alpha } from "../themes";
import { Btn, IconBtn, TopBar, useT, useTheme } from "./kit";

const MONO = Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Consolas, 'Courier New', monospace" });

function Spans({ spans, size, color }: { spans: Span[]; size: number; color?: string }) {
  const th = useTheme();
  return (
    <>
      {spans.map((s, i) => (
        <Text key={i} style={s.kind === "code" ? { fontFamily: MONO, fontSize: size * 0.92, color: th.ok } : { fontWeight: s.kind === "b" ? "800" : undefined, fontStyle: s.kind === "i" ? "italic" : undefined, color: color ?? th.text }}>{s.text}</Text>
      ))}
    </>
  );
}

/** Широкое (код, таблица) листается вбок само, страница остаётся на месте. */
function Wide({ children }: { children: React.ReactNode }) {
  const th = useTheme();
  return (
    <ScrollView horizontal style={{ backgroundColor: th.surface, borderRadius: 10, borderWidth: 1, borderColor: alpha(th.accent, 0.18), flexGrow: 0 }} contentContainerStyle={{ padding: 12 }}>
      {children}
    </ScrollView>
  );
}

export function Markdown({ text, size }: { text: string; size: number }) {
  const th = useTheme();
  const blocks = useMemo(() => parse(text), [text]);
  const line = { fontSize: size, lineHeight: Math.round(size * 1.5), color: th.text };
  return (
    <View style={{ gap: 12 }}>
      {blocks.map((b, i) => {
        if (b.kind === "h") return <Text key={i} accessibilityRole="header" style={{ color: th.accent, fontSize: size + 3, lineHeight: Math.round((size + 3) * 1.3), fontWeight: "800", marginTop: 8 }}>{b.spans.map((s) => s.text).join("")}</Text>;
        if (b.kind === "p") return <Text key={i} selectable style={line}><Spans spans={b.spans} size={size} /></Text>;
        if (b.kind === "li") {
          return (
            <View key={i} style={{ flexDirection: "row", gap: 8, marginTop: i && blocks[i - 1]!.kind === "li" ? -6 : 0 }}>
              <Text style={{ ...line, color: th.accent, minWidth: size }}>{b.mark}</Text>
              <Text selectable style={{ ...line, flex: 1 }}><Spans spans={b.spans} size={size} /></Text>
            </View>
          );
        }
        if (b.kind === "code") return <Wide key={i}><Text selectable style={{ fontFamily: MONO, fontSize: size * 0.85, lineHeight: Math.round(size * 1.3), color: th.text }}>{b.text}</Text></Wide>;
        const lengths = b.head.map((_, c) => Math.max(...[b.head, ...b.rows].map((r) => (r[c] ?? []).map((s) => s.text).join("").length)));
        return (
          <Wide key={i}>
            <View>
              {[b.head, ...b.rows].map((row, r) => (
                <View key={r} style={{ flexDirection: "row", borderTopWidth: r ? 1 : 0, borderTopColor: alpha(th.accent, 0.18) }}>
                  {b.head.map((_, c) => (
                    <Text key={c} selectable style={{ width: Math.min(230, Math.max(56, lengths[c]! * size * 0.58 + 16)), paddingRight: 14, paddingVertical: 6, fontSize: size * 0.92, lineHeight: Math.round(size * 1.35), fontWeight: r ? "400" : "800" }}>
                      <Spans spans={row[c] ?? []} size={size * 0.92} color={r ? undefined : th.second} />
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          </Wide>
        );
      })}
    </View>
  );
}

export function ArticleScreen({ place }: { place: Place }) {
  const th = useTheme();
  const tr = useT();
  const bottom = useSafeAreaInsets().bottom;
  const { font, lang, saved, back, open, markRead, toggleSaved, set } = useCourses();
  const size = useRef({ view: 0, content: 0 });
  const article = BOOK.article(place)!;
  const course = BOOK.course(place.course)!;
  const [prev, next] = [BOOK.near(place, -1), BOOK.near(place, 1)];
  const kept = saved.some((p) => key(p) === key(place));
  // Прочитано — когда показали конец; короткая статья видна целиком сразу.
  const measure = useCallback((part: Partial<{ view: number; content: number }>) => {
    Object.assign(size.current, part);
    const { view, content } = size.current;
    if (view && content && content <= view + 24) markRead(place);
  }, [markRead, place]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 60) markRead(place);
  };
  return (
    <View style={{ flex: 1 }}>
      <TopBar title={name(course.title, lang)} onBack={back}>
        <IconBtn icon="remove-circle-outline" label={tr("smaller")} color={font <= FONT.min ? th.muted : undefined} onPress={() => set({ font: Math.max(FONT.min, font - 1) })} />
        <IconBtn icon="add-circle-outline" label={tr("bigger")} color={font >= FONT.max ? th.muted : undefined} onPress={() => set({ font: Math.min(FONT.max, font + 1) })} />
        <IconBtn icon={kept ? "bookmark" : "bookmark-outline"} label={tr(kept ? "unsave" : "save")} color={th.accent} onPress={() => toggleSaved(place)} />
      </TopBar>
      <ScrollView onScroll={onScroll} scrollEventThrottle={120} onLayout={(e) => measure({ view: e.nativeEvent.layout.height })} onContentSizeChange={(_w, h) => measure({ content: h })}
        contentContainerStyle={{ padding: 18, paddingBottom: bottom + 28, width: "100%", maxWidth: 760, alignSelf: "center" }}>
        {article.module ? <Text style={{ color: th.muted, fontSize: 13, marginBottom: 4 }}>{article.module}</Text> : null}
        <Text accessibilityRole="header" style={{ color: th.text, fontSize: font + 9, lineHeight: Math.round((font + 9) * 1.25), fontWeight: "800", marginBottom: 14 }}>{article.title}</Text>
        <Markdown text={article.text} size={font} />
        <View style={{ flexDirection: "row", gap: 10, marginTop: 28 }}>
          {prev ? <Btn icon="arrow-back" label={tr("prev")} onPress={() => open(prev)} style={{ flex: 1 }} /> : null}
          {next ? <Btn kind="main" label={`${tr("next")}: ${BOOK.article(next)!.title}`} onPress={() => { markRead(place); open(next); }} style={{ flex: 2 }} /> : null}
        </View>
      </ScrollView>
    </View>
  );
}

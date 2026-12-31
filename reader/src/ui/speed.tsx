/** Скорочтение: гипердрайв, замер скорости, таблица Шульте. */
import Slider from "@react-native-community/slider";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { frameAt, frameMs, frameText, prevSentence, Ramp, tokenize } from "../rsvp";
import { useReader } from "../store";
import { alpha } from "../themes";
import { bare } from "../translate";
import { useWords } from "../useWords";
import { Bar, Btn, IconBtn, Note, st, TopBar, useT, useTheme } from "./kit";
import { useBook } from "./reading";

const clampWpm = (v: number) => Math.max(100, Math.min(1000, Math.round(v / 10) * 10));

/** Сколько кадров переводим вперёд. */
const AHEAD = 24;
function ahead(words: ReturnType<typeof tokenize>, from: number, chunk: number, n: number): string[] {
  const out: string[] = [];
  for (let i = from; i < words.length && out.length < n;) {
    const f = frameAt(words, i, chunk);
    out.push(bare(frameText(words, f).text));
    i = f[f.length - 1]! + 1;
  }
  return out;
}

export function RsvpScreen({ id }: { id: string }) {
  const data = useBook(id);
  const { open, patch, set, wpm, chunk, ramp, tr: trOn } = useReader();
  const tr = useT();
  const th = useTheme();
  const bottom = useSafeAreaInsets().bottom;
  const words = useMemo(() => (data ? tokenize(data.book.body()) : []), [data?.book]);
  const [at, setAt] = useState(() => (data ? data.book.wordAt(data.meta.place) : 0));
  const [on, setOn] = useState(false);
  const pos = useRef(at);
  const speed = useRef(new Ramp(wpm, wpm, 10, 30, "off"));
  const [now, setNow] = useState(wpm);

  const keep = () => {
    if (!data) return;
    const place = data.book.placeOf(pos.current);
    patch(id, { place, percent: pos.current >= data.book.words - 1 ? 1 : data.book.progress(place) });
  };
  const move = (i: number) => { pos.current = Math.max(0, Math.min(words.length - 1, i)); setAt(pos.current); };

  useEffect(() => {
    speed.current = new Ramp(ramp ? Math.round(wpm * 0.7) : wpm, wpm, 10, 5, ramp ? "smooth" : "off");
    setNow(speed.current.wpm);
  }, [wpm, ramp, on]);

  useEffect(() => {
    if (!on || !words.length) return;
    let timer: ReturnType<typeof setTimeout>;
    let due = Date.now();
    let shown = 0;
    const step = () => {
      const frame = frameAt(words, pos.current, chunk);
      const ms = frameMs(words, frame, speed.current.wpm);
      due += ms; // от расписания, а не от «сейчас»: иначе темп отстаёт
      if (due < Date.now()) due = Date.now();
      timer = setTimeout(() => {
        speed.current.tick(ms / 1000, frame.length);
        setNow(Math.round(speed.current.wpm));
        const next = pos.current + frame.length;
        if (next >= words.length) { pos.current = words.length - 1; setAt(pos.current); setOn(false); return; }
        pos.current = next;
        setAt(next);
        if (++shown % 40 === 0) keep();
        step();
      }, Math.max(10, due - Date.now()));
    };
    step();
    return () => { clearTimeout(timer); keep(); };
  }, [on, words, chunk]);

  // Перевод кадра: сейчас нужен один, но запрашиваем и ближайшие — к своему кадру они успеют прийти.
  const sample = useMemo(() => words.slice(0, 400).map((w) => w.text).join(" "), [words]);
  const dict = useWords(sample, data?.meta.lang ?? "");
  const frame = words.length ? frameAt(words, Math.min(at, words.length - 1), chunk) : [];
  const said = frame.length ? bare(frameText(words, frame).text) : "";
  useEffect(() => {
    if (!dict || !trOn || !frame.length) return;
    // Пополняем запас, когда он наполовину кончился: иначе на каждый кадр уходил бы свой запрос.
    const next = ahead(words, at, chunk, AHEAD);
    if (next.slice(0, AHEAD / 2).some((w) => w && dict.get(w) === undefined)) dict.want(next);
  }, [dict, trOn, at, chunk]);

  if (!data) return <Note busy text={tr("loading")} />;
  const back = () => { setOn(false); keep(); void open({ name: "read", id }); };
  if (!words.length) return <View style={{ flex: 1, backgroundColor: th.bg }}><TopBar title={tr("rsvp")} onBack={back} /><Note text={tr("emptyBook")} /></View>;
  const { text, orp } = frameText(words, frame);
  const shown = dict && trOn ? dict.get(said) || (dict.failed && !on ? tr("noTr") : " ") : "";
  const size = Math.max(22, Math.min(40, 460 / Math.max(10, text.length)));
  const line = { fontSize: size, lineHeight: size * 1.4, fontWeight: "700" as const };

  return (
    <View style={{ flex: 1, backgroundColor: th.bg }}>
      <TopBar title={data.meta.title} onBack={back} />
      <Bar part={at / words.length} />
      <Pressable accessibilityRole="button" accessibilityLabel={tr(on ? "pause" : "play")} onPress={() => { setOn(!on); if (on) keep(); }} style={{ flex: 1, justifyContent: "center", minHeight: 120 }}>
        <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: alpha(th.accent, 0.35), paddingVertical: 22, flexDirection: "row" }}>
          {/* буква, на которую смотрят, всегда в одной точке экрана */}
          <Text numberOfLines={1} style={[line, { width: "38%", textAlign: "right", color: th.text }]}>{text.slice(0, orp)}</Text>
          <Text style={[line, { color: th.second }]}>{text[orp]}</Text>
          <Text numberOfLines={1} style={[line, { flex: 1, color: th.text }]}>{text.slice(orp + 1)}</Text>
        </View>
        {shown ? <Text testID="word-tr" numberOfLines={2} style={{ color: th.accent, textAlign: "center", marginTop: 14, paddingHorizontal: 16, minHeight: 52, fontSize: 20, lineHeight: 26, fontWeight: "600" }}>{shown}</Text> : null}
        <Text style={{ color: th.muted, textAlign: "center", marginTop: 14, fontSize: 14 }}>{tr("wpm", now)}</Text>
      </Pressable>
      <View style={{ gap: 10, padding: 16, paddingBottom: bottom + 14, backgroundColor: th.surface, borderTopWidth: 1, borderTopColor: alpha(th.accent, 0.25) }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }}>
          <IconBtn icon="play-skip-back" label={tr("sentence")} onPress={() => move(prevSentence(words, pos.current))} />
          <Btn kind="main" icon={on ? "pause" : "play"} label={tr(on ? "pause" : "play")} onPress={() => { setOn(!on); if (on) keep(); }} style={{ minWidth: 150 }} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <IconBtn icon="remove" label={tr("slower")} onPress={() => set({ wpm: clampWpm(wpm - 20) })} />
          <Slider style={{ flex: 1, height: 36 }} minimumValue={100} maximumValue={1000} step={10} value={wpm} onValueChange={(v) => set({ wpm: clampWpm(v) })} minimumTrackTintColor={th.accent} maximumTrackTintColor={alpha(th.accent, 0.3)} thumbTintColor={th.accent} />
          <IconBtn icon="add" label={tr("faster")} onPress={() => set({ wpm: clampWpm(wpm + 20) })} />
          <Text style={{ color: th.text, width: 92, textAlign: "right", fontSize: 14, fontWeight: "700" }}>{tr("wpm", wpm)}</Text>
        </View>
        <View style={[st.wrap, { alignItems: "center" }]}>
          <Text style={{ color: th.muted, fontSize: 14 }}>{tr("atOnce")}</Text>
          {[1, 2, 3].map((n) => <Btn key={n} label={String(n)} on={chunk === n} onPress={() => set({ chunk: n })} />)}
          <Btn icon="trending-up" label={tr("ramp")} on={ramp} onPress={() => set({ ramp: !ramp })} />
          {dict ? <Btn icon="language" label={tr("wordTr")} on={trOn} onPress={() => set({ tr: !trOn })} /> : null}
        </View>
      </View>
    </View>
  );
}

/** Отрывок целыми абзацами, 150–300 слов, от места чтения. */
export function MeasureScreen({ id }: { id: string }) {
  const data = useBook(id);
  const { open, record, set, best, font } = useReader();
  const tr = useT();
  const th = useTheme();
  const [from, setFrom] = useState(() => (data ? data.book.row(data.meta.place) : 0));
  const [began, setBegan] = useState(0);
  const [got, setGot] = useState<{ wpm: number; record: boolean } | null>(null);
  const part = useMemo(() => {
    const out: string[] = [];
    let n = 0, row = from;
    if (data) for (; row < data.book.shown.length && n < 150; row++) {
      const s = data.book.all[data.book.shown[row]!]!;
      const w = s.split(/\s+/).length;
      out.push(n + w > 320 ? s.split(/\s+/).slice(0, 320 - n).join(" ") + "…" : s);
      n += Math.min(w, 320 - n);
    }
    return { out, n, next: row };
  }, [data?.book, from]);
  if (!data) return <Note busy text={tr("loading")} />;
  const finish = () => {
    const wpm = Math.round(part.n / Math.max(1 / 60, (Date.now() - began) / 60_000));
    setBegan(0);
    if (wpm > 1500) return; // нажали сразу — это не чтение
    setGot({ wpm, record: record("measure", wpm) });
  };
  return (
    <View style={{ flex: 1, backgroundColor: th.bg }}>
      <TopBar title={tr("measure")} onBack={() => void open(null)} />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 14 }}>
        {part.n < 20 ? <Note text={tr("emptyBook")} /> : got ? (
          <>
            <Text style={{ color: th.accent, fontSize: 40, fontWeight: "800", textAlign: "center", marginTop: 24 }}>{tr("wpm", got.wpm)}</Text>
            <Text style={{ color: th.second, fontSize: 15, textAlign: "center" }}>{got.record ? tr("record") : tr("best", tr("wpm", best.measure ?? got.wpm))}</Text>
            <Btn kind="main" icon="flash" label={tr("rsvp")} onPress={() => { set({ wpm: clampWpm(got.wpm * 1.2) }); void open({ name: "rsvp", id }); }} />
            <Btn label={tr("again")} onPress={() => { setGot(null); setFrom(part.next < data.book.shown.length ? part.next : 0); }} />
          </>
        ) : began ? (
          <>
            {part.out.map((s, i) => <Text key={i} style={{ color: th.text, fontSize: font, lineHeight: font * 1.55 }}>{s}</Text>)}
            <Btn kind="main" icon="checkmark" label={tr("done")} onPress={finish} />
          </>
        ) : (
          <>
            <Note text={tr("measureHint")} />
            <Btn kind="main" icon="play" label={tr("begin")} onPress={() => setBegan(Date.now())} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const shuffled = () => {
  const a = Array.from({ length: 25 }, (_, i) => i + 1);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

export function SchulteScreen() {
  const { open, record, best } = useReader();
  const tr = useT();
  const th = useTheme();
  const [cells, setCells] = useState(shuffled);
  const [next, setNext] = useState(1);
  const [wrong, setWrong] = useState(0);
  const [got, setGot] = useState<{ sec: number; record: boolean } | null>(null);
  const began = useRef(0);
  const tap = (n: number) => {
    if (got) return;
    if (n !== next) { setWrong(n); return; }
    setWrong(0);
    if (n === 1) began.current = Date.now();
    if (n === 25) {
      const sec = Math.round((Date.now() - began.current) / 100) / 10;
      setGot({ sec, record: record("schulte", sec, true) });
    }
    setNext(n + 1);
  };
  const again = () => { setCells(shuffled()); setNext(1); setWrong(0); setGot(null); };
  return (
    <View style={{ flex: 1, backgroundColor: th.bg }}>
      <TopBar title={tr("schulte")} onBack={() => void open(null)} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, alignItems: "center" }}>
        <Text style={{ color: th.muted, fontSize: 14, textAlign: "center" }}>{tr("schulteHint")}</Text>
        <View style={{ width: "100%", maxWidth: 420, aspectRatio: 1, flexDirection: "row", flexWrap: "wrap" }}>
          {cells.map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={String(n)} onPress={() => tap(n)} style={({ pressed }) => ({ width: "20%", height: "20%", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: alpha(th.accent, 0.4), backgroundColor: wrong === n ? alpha(th.danger, 0.4) : pressed ? alpha(th.accent, 0.3) : th.surface })}>
              <Text style={{ color: th.text, fontSize: 24, fontWeight: "700" }}>{n}</Text>
            </Pressable>
          ))}
        </View>
        <Text accessibilityLiveRegion="polite" style={{ color: got ? th.accent : th.text, fontSize: 20, fontWeight: "800" }}>{got ? tr("sec", got.sec) : next}</Text>
        {got ? <Text style={{ color: th.second, fontSize: 15 }}>{got.record ? tr("record") : tr("best", tr("sec", best.schulte ?? got.sec))}</Text> : null}
        <Btn label={tr("again")} icon="refresh" onPress={again} />
      </ScrollView>
    </View>
  );
}

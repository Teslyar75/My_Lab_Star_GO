import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import type { Place } from "./bookModel";
import { dropBook, loadBook, saveBook } from "./files";
import { isEmbedded, onHostMessage, postToHost } from "./host";
import { deviceLang, isLang, type Lang } from "./i18n";
import { addSeconds, GOALS, isDays, minutes, type Days } from "./habit";
import { cleanLook, LOOK, type Look } from "./paper";
import { isSkin, type SkinId } from "./themes";
import { countWords, plan as findByRules, type Range, type TrimItem } from "./trim";

export type Tab = "shelf" | "catalog" | "speed" | "skins";
/** Закладка (to < from) или цитата: предложения абзаца с from по to. */
export type Mark = { id: string; block: number; from: number; to: number; color: number; note: string; text: string; at: number };
export type BookMeta = {
  id: string; title: string; author: string; lang: string; words: number;
  drop: Range[]; place: Place; percent: number; opened: number; marks?: Mark[];
};
export type Screen = { name: "read" | "edit" | "rsvp" | "measure"; id: string } | { name: "schulte" } | null;
export type Found = { items: TrimItem[]; by: "ai" | "rules"; agent: string };

const KEY = "star_reader_v1";
type Saved = { skin: SkinId; own: boolean; look: Look; goal: number; days: Days; voice: number; lang: Lang; books: BookMeta[]; wpm: number; chunk: number; ramp: boolean; tr: boolean; font: number; best: Record<string, number> };

type State = Saved & {
  ready: boolean;
  embedded: boolean;
  callsign: string;
  hostSkin: SkinId;
  tab: Tab;
  screen: Screen;
  /** Открытая книга: текст держим один. */
  text: { id: string; body: string } | null;

  init: () => () => void;
  go: (tab: Tab) => void;
  open: (screen: Screen) => Promise<void>;
  add: (b: { title: string; author?: string; lang?: string }, text: string) => Promise<BookMeta>;
  patch: (id: string, p: Partial<BookMeta>) => void;
  remove: (id: string) => Promise<void>;
  /** Внутри программы скин общий с ней, пока здесь не выбрали свой. */
  setSkin: (skin: SkinId) => void;
  followHost: () => void;
  setLook: (p: Partial<Look>) => void;
  /** Прочитано ещё столько секунд; true — цель дня выполнена именно сейчас. */
  readFor: (seconds: number) => boolean;
  set: (p: Partial<Pick<Saved, "goal" | "voice" | "lang" | "wpm" | "chunk" | "ramp" | "tr" | "font">>) => void;
  record: (code: string, value: number, less?: boolean) => boolean;
};

export const useReader = create<State>((set, get) => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const save = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      const { skin, own, look, goal, days, voice, lang, books, wpm, chunk, ramp, tr, font, best } = get();
      void AsyncStorage.setItem(KEY, JSON.stringify({ skin, own, look, goal, days, voice, lang, books, wpm, chunk, ramp, tr, font, best })).catch(() => undefined);
    }, 250);
  };
  return {
    ready: false, embedded: isEmbedded(), skin: "spaceship", own: false, hostSkin: "spaceship", look: LOOK, goal: 20, days: {}, voice: 1, lang: deviceLang(), callsign: "", tab: "shelf", screen: null, text: null,
    books: [], wpm: 250, chunk: 1, ramp: false, tr: false, font: 18, best: {},

    init: () => {
      void AsyncStorage.getItem(KEY)
        .then((raw) => {
          const d = JSON.parse(raw || "{}") as Partial<Saved>;
          set((s) => ({
            skin: isSkin(d.skin) ? d.skin : s.skin,
            own: s.embedded && d.own === true && isSkin(d.skin),
            look: cleanLook(d.look), goal: GOALS.includes(d.goal as number) ? d.goal! : s.goal, days: isDays(d.days) ? d.days : {},
            voice: Math.min(2, Math.max(0.5, Number(d.voice) || 1)),
            lang: isLang(d.lang) ? d.lang : s.lang,
            books: Array.isArray(d.books) ? d.books : [],
            wpm: Number(d.wpm) || s.wpm, chunk: Number(d.chunk) || s.chunk, ramp: !!d.ramp, tr: d.tr === true, font: Number(d.font) || s.font, best: d.best ?? {},
          }));
        })
        .catch(() => undefined)
        .finally(() => { set({ ready: true }); postToHost("ready"); });
      return onHostMessage((m) => {
        if (m.type !== "context") return;
        set((s) => ({
          hostSkin: isSkin(m.skin) ? m.skin : s.hostSkin,
          skin: isSkin(m.skin) && !s.own ? m.skin : s.skin,
          lang: isLang(m.uiLang) ? m.uiLang : s.lang,
          callsign: typeof m.callsign === "string" ? m.callsign : s.callsign,
        }));
      });
    },
    go: (tab) => set({ tab, screen: null }),
    open: async (screen) => {
      if (screen && "id" in screen) {
        if (get().text?.id !== screen.id) set({ text: { id: screen.id, body: await loadBook(screen.id) } });
        get().patch(screen.id, { opened: Date.now() });
      }
      set({ screen });
    },
    add: async (b, text) => {
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      await saveBook(id, text);
      const meta: BookMeta = {
        id, title: b.title, author: b.author ?? "", lang: b.lang ?? "", words: countWords(text),
        drop: [], place: { block: 0, word: 0 }, percent: 0, opened: Date.now(),
      };
      set((s) => ({ books: [meta, ...s.books] }));
      save();
      return meta;
    },
    patch: (id, p) => { set((s) => ({ books: s.books.map((b) => (b.id === id ? { ...b, ...p } : b)) })); save(); },
    remove: async (id) => {
      set((s) => ({ books: s.books.filter((b) => b.id !== id), text: s.text?.id === id ? null : s.text }));
      save();
      await dropBook(id).catch(() => undefined);
    },
    setSkin: (skin) => { set((s) => ({ skin, own: s.embedded })); save(); },
    followHost: () => { set((s) => ({ own: false, skin: s.hostSkin })); save(); },
    setLook: (p) => { set((s) => ({ look: { ...s.look, ...p } })); save(); },
    readFor: (seconds) => {
      const { days, goal } = get();
      const now = new Date();
      const was = minutes(days, now);
      const next = addSeconds(days, now, seconds);
      set({ days: next });
      save();
      return was < goal && minutes(next, now) >= goal;
    },
    set: (p) => { set(p); save(); },
    record: (code, value, less = false) => {
      const was = get().best[code];
      if (was !== undefined && (less ? was <= value : was >= value)) return false;
      set((s) => ({ best: { ...s.best, [code]: value } }));
      save();
      return true;
    },
  };
});

// ----------------------------------------------------------------- поиск лишнего
let asked = 0;
/** Внутри программы ищет её бортовой ИИ (ключи у неё), на телефоне — признаки. */
export function findExtras(text: string, title: string): { result: Promise<Found>; skip: () => void } {
  const local = (): Found => ({ ...findByRules(text), agent: "" });
  if (!isEmbedded()) return { result: new Promise((ok) => setTimeout(() => ok(local()), 30)), skip: () => undefined };
  const id = ++asked;
  let finish: (f: Found) => void = () => undefined;
  const result = new Promise<Found>((ok) => { finish = ok; });
  const off = onHostMessage((m) => {
    if (m.type !== "trim-plan" || m.id !== id) return;
    done(Array.isArray(m.items) ? { items: m.items as TrimItem[], by: m.by === "ai" ? "ai" : "rules", agent: String(m.agent ?? "") } : local());
  });
  const timer = setTimeout(() => done(local()), 150_000);
  function done(f: Found) {
    off();
    clearTimeout(timer);
    finish(f);
  }
  postToHost("trim", { id, text, title });
  return { result, skip: () => { postToHost("trim-skip", { id }); done(local()); } };
}

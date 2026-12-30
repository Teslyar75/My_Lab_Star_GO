import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { BOOK } from "./book";
import { key, type Place } from "./content";
import { isEmbedded, onHostMessage, postToHost } from "./host";
import { deviceLang, isLang, type Lang } from "./i18n";
import { isSkin, type SkinId } from "./themes";

export type Tab = "courses" | "search" | "terms" | "saved" | "skins";
export const FONT = { min: 13, max: 24 };

const KEY = "star_courses_v1";
type Saved = { skin: SkinId; own: boolean; lang: Lang; font: number; read: string[]; saved: Place[]; last: Place | null };

type State = Saved & {
  ready: boolean;
  embedded: boolean;
  callsign: string;
  hostSkin: SkinId;
  tab: Tab;
  /** Открытый курс и открытая статья; статья лежит поверх. */
  course: string | null;
  place: Place | null;
  init: () => () => void;
  go: (tab: Tab) => void;
  openCourse: (id: string | null) => void;
  open: (place: Place | null) => void;
  /** Шаг назад; false — уходить некуда, это забота телефона. */
  back: () => boolean;
  markRead: (place: Place) => void;
  toggleSaved: (place: Place) => void;
  /** Внутри программы скин общий с ней, пока здесь не выбрали свой. */
  setSkin: (skin: SkinId) => void;
  followHost: () => void;
  set: (p: Partial<Pick<Saved, "lang" | "font">>) => void;
};

/** Только то, что ещё есть в справочнике: статью могли убрать или переименовать. */
const alive = (p: unknown): p is Place =>
  !!p && typeof p === "object" && !!BOOK.article({ course: String((p as Place).course), article: String((p as Place).article) });

export const useCourses = create<State>((set, get) => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const save = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      const { skin, own, lang, font, read, saved, last } = get();
      void AsyncStorage.setItem(KEY, JSON.stringify({ skin, own, lang, font, read, saved, last })).catch(() => undefined);
    }, 250);
  };
  return {
    ready: false, embedded: isEmbedded(), callsign: "", tab: "courses", course: null, place: null,
    skin: "spaceship", own: false, hostSkin: "spaceship", lang: deviceLang(), font: 16, read: [], saved: [], last: null,

    init: () => {
      void AsyncStorage.getItem(KEY)
        .then((raw) => {
          const d = JSON.parse(raw || "{}") as Partial<Saved>;
          set((s) => ({
            skin: isSkin(d.skin) ? d.skin : s.skin,
            own: s.embedded && d.own === true && isSkin(d.skin),
            lang: isLang(d.lang) ? d.lang : s.lang,
            font: Math.min(FONT.max, Math.max(FONT.min, Number(d.font) || s.font)),
            read: Array.isArray(d.read) ? d.read.filter((x) => typeof x === "string") : [],
            saved: Array.isArray(d.saved) ? d.saved.filter(alive) : [],
            last: alive(d.last) ? d.last : null,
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
    go: (tab) => set({ tab, course: null, place: null }),
    openCourse: (course) => set({ course, place: null }),
    open: (place) => { set(place ? { place, last: place } : { place }); if (place) save(); },
    back: () => {
      const { place, course, tab } = get();
      if (place) set({ place: null });
      else if (course) set({ course: null });
      else if (tab !== "courses") set({ tab: "courses" });
      else return false;
      return true;
    },
    markRead: (place) => {
      if (get().read.includes(key(place))) return;
      set((s) => ({ read: [...s.read, key(place)] }));
      save();
    },
    toggleSaved: (place) => {
      set((s) => ({ saved: s.saved.some((p) => key(p) === key(place)) ? s.saved.filter((p) => key(p) !== key(place)) : [place, ...s.saved] }));
      save();
    },
    setSkin: (skin) => { set((s) => ({ skin, own: s.embedded })); save(); },
    followHost: () => { set((s) => ({ own: false, skin: s.hostSkin })); save(); },
    set: (p) => { set(p); save(); },
  };
});

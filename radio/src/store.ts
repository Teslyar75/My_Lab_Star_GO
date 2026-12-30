import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlayer, requestNotificationPermissionsAsync, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { Platform } from "react-native";
import { create } from "zustand";
import { isEmbedded, onHostMessage, postToHost } from "./host";
import { deviceLang, isLang, t, type Lang } from "./i18n";
import { openLive, type Live } from "./liveMp3";
import { nowPlaying } from "./nowPlaying";
import { freshUrl, stationId, type Limits, type Station } from "./stations";
import { isSkin, type SkinId } from "./themes";

export type Tab = "air" | "search" | "favs" | "skins";
const KEY = "star_radio_v1";
const POLL_MS = 12_000; // как в радиорубке веба

export const LIMITS: Limits = {
  httpsOnly: Platform.OS === "web" && typeof location !== "undefined" && location.protocol === "https:",
  noHls:
    Platform.OS === "web" && typeof document !== "undefined" &&
    !document.createElement("audio").canPlayType("application/vnd.apple.mpegurl"),
};

type State = {
  ready: boolean;
  embedded: boolean;
  skin: SkinId;
  /** Внутри программы: скин выбран здесь, а не взят у неё. */
  own: boolean;
  hostSkin: SkinId;
  lang: Lang;
  callsign: string;
  tab: Tab;
  playerOpen: boolean;
  favs: Station[];
  recent: Station[];
  volume: number;
  station: Station | null;
  playing: boolean;
  loading: boolean;
  error: string;
  track: string;
  /** Узнать название трека негде: станция его не передаёт или это обычная вкладка браузера. */
  noTitles: boolean;
  history: string[];
  /** Жанр, с которым открыть поиск. */
  tag: string;

  init: () => () => void;
  go: (tab: Tab, tag?: string) => void;
  openPlayer: (open: boolean) => void;
  setSkin: (skin: SkinId) => void;
  followHost: () => void;
  setLang: (lang: Lang) => void;
  setVolume: (v: number) => void;
  play: (s: Station) => Promise<void>;
  pause: () => void;
  toggle: () => void;
  step: (dir: 1 | -1) => void;
  toggleFav: (s: Station) => void;
};

let player: AudioPlayer | null = null;
let live: Live | null = null;
let silence: ReturnType<typeof setTimeout> | null = null;
/** Столько ждём первого звука: дальше станция не играет, а не «загружается». */
const SILENCE_MS = 20_000;
let sub: { remove: () => void } | null = null;
let poll: ReturnType<typeof setInterval> | null = null;
let seq = 0;
let audioReady = false;

async function prepareAudio() {
  if (audioReady) return;
  audioReady = true;
  try {
    await setAudioModeAsync({ shouldPlayInBackground: true, playsInSilentMode: true, interruptionMode: "doNotMix" });
    if (Platform.OS === "android") await requestNotificationPermissionsAsync(); // кнопки на экране блокировки
  } catch {
    /* без уведомления радио тоже играет */
  }
}

function drop() {
  if (poll) clearInterval(poll);
  poll = null;
  if (silence) clearTimeout(silence);
  silence = null;
  live?.stop();
  live = null;
  sub?.remove();
  sub = null;
  const old = player;
  player = null;
  if (!old) return;
  try {
    old.clearLockScreenControls();
  } catch {
    /* нет в браузере */
  }
  old.pause();
  old.remove();
}

export const useRadio = create<State>((set, get) => {
  const save = () => {
    const { skin, own, lang, favs, recent, volume, station, embedded } = get();
    // Язык и «Мои волны» встроенного модуля принадлежат программе, скин — пока не выбрали свой.
    const data = embedded ? { recent, volume, station, own, skin } : { skin, lang, favs, recent, volume, station };
    void AsyncStorage.setItem(KEY + (embedded ? ":host" : ""), JSON.stringify(data)).catch(() => undefined);
  };

  const lockScreen = () => {
    const { station, track } = get();
    if (!player || !station) return;
    try {
      player.setActiveForLockScreen(
        true,
        { title: track || station.name, artist: station.name, albumTitle: station.country || "Star Radio", artworkUrl: station.favicon || undefined },
        { showSeekForward: false, showSeekBackward: false },
      );
    } catch {
      /* не поддерживается */
    }
  };

  const startPoll = (url: string, mine: number) => {
    if (poll) clearInterval(poll);
    let misses = 0;
    const ask = async () => {
      const title = await nowPlaying(url);
      if (mine !== seq || !get().playing) return;
      if (title === null) {
        if (poll) clearInterval(poll);
        poll = null;
        set({ noTitles: true });
      } else if (!title) {
        if (++misses === 2 && !get().track) set({ noTitles: true });
      } else if (title !== get().track) {
        set((s) => ({ track: title, noTitles: false, history: [title, ...s.history.filter((x) => x !== title)].slice(0, 40) }));
        lockScreen();
      }
    };
    poll = setInterval(() => void ask(), POLL_MS);
    void ask();
  };

  return {
    ready: false,
    embedded: isEmbedded(),
    skin: "spaceship",
    own: false,
    hostSkin: "spaceship",
    lang: deviceLang(),
    callsign: "",
    tab: "air",
    playerOpen: false,
    favs: [],
    recent: [],
    volume: 0.7,
    station: null,
    playing: false,
    loading: false,
    error: "",
    track: "",
    noTitles: false,
    history: [],
    tag: "",

    init: () => {
      const embedded = get().embedded;
      void AsyncStorage.getItem(KEY + (embedded ? ":host" : ""))
        .then((raw) => {
          const d = JSON.parse(raw || "{}") as Partial<State>;
          set((s) => ({
            recent: Array.isArray(d.recent) ? d.recent : s.recent,
            volume: typeof d.volume === "number" ? d.volume : s.volume,
            station: s.station ?? d.station ?? null,
            ...(embedded ? (d.own && isSkin(d.skin) ? { own: true, skin: d.skin } : {}) : {
              skin: isSkin(d.skin) ? d.skin : s.skin,
              lang: isLang(d.lang) ? d.lang : s.lang,
              favs: Array.isArray(d.favs) ? d.favs : s.favs,
            }),
          }));
        })
        .catch(() => undefined)
        .finally(() => {
          set({ ready: true });
          postToHost("ready");
        });
      return onHostMessage((m) => {
        if (m.type === "pause") get().pause();
        if (m.type !== "context") return;
        set((s) => ({
          hostSkin: isSkin(m.skin) ? m.skin : s.hostSkin,
          skin: isSkin(m.skin) && !s.own ? m.skin : s.skin,
          lang: isLang(m.uiLang) ? m.uiLang : s.lang,
          callsign: typeof m.callsign === "string" ? m.callsign : s.callsign,
          favs: Array.isArray(m.favs) ? (m.favs as Station[]) : s.favs,
        }));
      });
    },

    go: (tab, tag = "") => set({ tab, tag, playerOpen: false }),
    openPlayer: (playerOpen) => set({ playerOpen }),
    setSkin: (skin) => { set((s) => ({ skin, own: s.embedded })); save(); },
    followHost: () => { set((s) => ({ own: false, skin: s.hostSkin })); save(); },
    setLang: (lang) => { set({ lang }); save(); },
    setVolume: (v) => {
      const volume = Math.max(0, Math.min(1, v));
      if (player) player.volume = volume;
      set({ volume });
      save();
    },

    play: async (s) => {
      const mine = ++seq;
      const same = get().station && stationId(get().station!) === stationId(s);
      drop();
      set({ station: s, loading: true, playing: false, error: "", track: "", noTitles: false, history: same ? get().history : [] });
      postToHost("playing");
      const [url] = await Promise.all([freshUrl(s), prepareAudio()]);
      if (mine !== seq) return;
      const use = LIMITS.httpsOnly && !url.startsWith("https://") ? s.url : url;
      const source = Platform.OS === "web" ? await openLive(use) : null;
      if (mine !== seq) {
        source?.stop();
        return;
      }
      live = source;
      const fail = () => {
        drop();
        set({ playing: false, loading: false, error: t(get().lang, "errStream") });
      };
      try {
        const p = createAudioPlayer({ uri: source?.uri ?? use }, { updateInterval: 500 });
        player = p;
        if (Platform.OS === "web") silence = setTimeout(() => mine === seq && fail(), SILENCE_MS);
        p.volume = get().volume;
        sub = p.addListener("playbackStatusUpdate", (st) => {
          if (mine !== seq) return;
          if (st.error) {
            fail();
            return;
          }
          if (st.isLoaded && silence) {
            clearTimeout(silence);
            silence = null;
          }
          const loading = st.playing && (!st.isLoaded || st.isBuffering);
          if (loading !== get().loading) set({ loading });
          if (st.isLoaded && st.playing !== get().playing) set({ playing: st.playing });
        });
        p.play();
        set({ playing: true });
        lockScreen();
        startPoll(use, mine);
        set((x) => ({ recent: [s, ...x.recent.filter((r) => stationId(r) !== stationId(s))].slice(0, 20) }));
        save();
      } catch {
        fail();
      }
    },

    // Прямой эфир на паузе устаревает: останавливаем поток, «пуск» подключается заново.
    pause: () => {
      seq++;
      drop();
      set({ playing: false, loading: false });
    },
    toggle: () => {
      const { playing, loading, station, pause, play } = get();
      if (playing || loading) pause();
      else if (station) void play(station);
    },
    step: (dir) => {
      const { favs, station, play } = get();
      if (!favs.length) return;
      const i = station ? favs.findIndex((f) => stationId(f) === stationId(station)) : -1;
      const n = i < 0 ? (dir > 0 ? 0 : favs.length - 1) : (i + dir + favs.length) % favs.length;
      void play(favs[n]!);
    },
    toggleFav: (s) => {
      const id = stationId(s);
      const cur = get().favs;
      const favs = cur.some((f) => stationId(f) === id) ? cur.filter((f) => stationId(f) !== id) : [s, ...cur].slice(0, 80);
      set({ favs });
      postToHost("favs", { favs });
      save();
    },
  };
});

/** Семь скинов Star Typing: цвета — packages/themes, волны скина — stamina/themes/*.json («radio»). */
import type { ImageSourcePropType } from "react-native";

export type SkinId = "spaceship" | "bathyscaphe" | "steampunk" | "scriptorium" | "neon_city" | "zen_garden" | "old_england";
export type Waves = { tags: string[]; pinned: string[]; country?: string };
export type Theme = {
  id: SkinId;
  name: Record<string, string>;
  dark: boolean;
  bg: string; surface: string; raised: string; accent: string; second: string;
  ok: string; text: string; muted: string; danger: string;
  waves: Waves;
  banner: ImageSourcePropType;
};

export const THEMES: Record<SkinId, Theme> = {
  spaceship: {
    id: "spaceship",
    name: {"ru": "Звездолёт", "uk": "Зореліт", "en": "Starship", "de": "Raumschiff"},
    dark: true,
    bg: "#03060C", surface: "#081221", raised: "#0D1C33", accent: "#00E5FF", second: "#FFB000",
    ok: "#3DFF8A", text: "#D6F4FF", muted: "#6F90AB", danger: "#FF3B5C",
    waves: {"tags": ["ambient", "chillout", "lofi", "synthwave"], "pinned": ["Groove Salad", "Deep Space One", "Space Station Soma", "DEF CON", "Drone Zone", "Lofi"]},
    banner: require("../assets/skins/spaceship.webp"),
  },
  bathyscaphe: {
    id: "bathyscaphe",
    name: {"ru": "Батискаф", "uk": "Батискаф", "en": "Bathyscaphe", "de": "Tauchboot"},
    dark: true,
    bg: "#021219", surface: "#06303a", raised: "#0a4550", accent: "#2ee6c5", second: "#ffcf4a",
    ok: "#5dffb0", text: "#bff7ee", muted: "#8ab0b0", danger: "#ff5a4e",
    waves: {"tags": ["ambient", "dark ambient", "chillout", "new age"], "pinned": ["Cryosleep", "Drone Zone", "Ambient Sleeping Pill", "Deep Space One"]},
    banner: require("../assets/skins/bathyscaphe.webp"),
  },
  steampunk: {
    id: "steampunk",
    name: {"ru": "Стимпанк-мастерская", "uk": "Стимпанк", "en": "Steampunk Workshop", "de": "Steampunk-Werkstatt"},
    dark: true,
    bg: "#1b120b", surface: "#3a2616", raised: "#4a3220", accent: "#c8963e", second: "#e0a83b",
    ok: "#7fb069", text: "#f3e2c3", muted: "#b59c83", danger: "#c36559",
    waves: {"tags": ["electro swing", "swing", "steampunk", "jazz"], "pinned": ["Electro Swing", "Steampunk", "Classic Vinyl", "Jazz Radio"]},
    banner: require("../assets/skins/steampunk.webp"),
  },
  scriptorium: {
    id: "scriptorium",
    name: {"ru": "Скрипторий", "uk": "Скрипторій", "en": "Scriptorium", "de": "Skriptorium"},
    dark: false,
    bg: "#d6c9ae", surface: "#f0e6d2", raised: "#faf5e9", accent: "#644b34", second: "#80432e",
    ok: "#4a6535", text: "#2a2017", muted: "#52463a", danger: "#a33226",
    waves: {"tags": ["medieval", "early music", "choral", "baroque"], "pinned": ["Ancient FM", "CEU Medieval", "Concertzender Oude Muziek", "Early Music", "Choral"]},
    banner: require("../assets/skins/scriptorium.webp"),
  },
  neon_city: {
    id: "neon_city",
    name: {"ru": "Неон-Сити", "uk": "Неон-Сіті", "en": "Neon City", "de": "Neon-Stadt"},
    dark: true,
    bg: "#0a0612", surface: "#170c26", raised: "#241438", accent: "#00f0ff", second: "#faff00",
    ok: "#39ff88", text: "#e6e0ff", muted: "#8c7da2", danger: "#ff3355",
    waves: {"tags": ["synthwave", "retrowave", "vaporwave", "city pop"], "pinned": ["Nightride FM", "Nightwave Plaza", "Vaporwaves", "Retrowave", "Japan City Pop"]},
    banner: require("../assets/skins/neon_city.webp"),
  },
  zen_garden: {
    id: "zen_garden",
    name: {"ru": "Сад дзен", "uk": "Сад дзен", "en": "Zen Garden", "de": "Zen-Garten"},
    dark: false,
    bg: "#dcd8ca", surface: "#f1eee4", raised: "#faf8f2", accent: "#46684f", second: "#7f4f36",
    ok: "#48704a", text: "#292926", muted: "#54524b", danger: "#a33a30",
    waves: {"tags": ["zen", "meditation", "japanese", "new age"], "pinned": ["Costa del Mar - Zen", "Jazz Sakura", "Yoga Chill", "Ambient Sleeping Pill"]},
    banner: require("../assets/skins/zen_garden.webp"),
  },
  old_england: {
    id: "old_england",
    name: {"ru": "Старая Англия", "uk": "Стара Англія", "en": "Old England", "de": "Altes England"},
    dark: true,
    bg: "#14181c", surface: "#232b31", raised: "#2e3840", accent: "#e8c766", second: "#d4af37",
    ok: "#5fa872", text: "#ece4d0", muted: "#a79e8b", danger: "#e0495e",
    waves: {"tags": ["jazz", "swing", "big band", "oldies", "classical", "bbc"], "country": "GB", "pinned": ["BBC Radio 3", "Jazz FM", "Boom Radio", "BBC Radio 4", "Scala Radio"]},
    banner: require("../assets/skins/old_england.webp"),
  },
};
export const SKIN_IDS = Object.keys(THEMES) as SkinId[];
export const isSkin = (v: unknown): v is SkinId => typeof v === "string" && v in THEMES;

export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

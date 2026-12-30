/** Вид страницы: цвет бумаги, шрифт, воздух. Скин задаёт приложение, бумагу — читатель. */
import { Platform } from "react-native";
import { alpha, type Theme } from "./themes";

export const PAPERS = ["skin", "day", "sepia", "dusk", "night"] as const;
export type Paper = (typeof PAPERS)[number];
export const FACES = ["sans", "serif", "mono"] as const;
export type Face = (typeof FACES)[number];
export const MODES = ["pages", "scroll", "focus"] as const;
/** pages — листать, scroll — лента, focus — по одному абзацу. bold — опорные буквы, info — строка со страницей и процентом. */
export type Look = { mode: (typeof MODES)[number]; bold: boolean; info: boolean; paper: Paper; face: Face; gap: 0 | 1 | 2; pad: 0 | 1 | 2 };
export const LOOK: Look = { mode: "pages", bold: false, info: true, paper: "skin", face: "serif", gap: 1, pad: 1 };

type Ink = { bg: string; text: string; muted: string; accent: string };
const INKS: Record<Exclude<Paper, "skin">, Ink> = {
  day: { bg: "#ffffff", text: "#1c1c1e", muted: "#63636a", accent: "#0b57c2" },
  sepia: { bg: "#f6ecd8", text: "#3b2f20", muted: "#75634a", accent: "#8c4a16" },
  dusk: { bg: "#2b2d33", text: "#d8d4cb", muted: "#a09c93", accent: "#e7b765" },
  night: { bg: "#000000", text: "#b9b9b9", muted: "#858585", accent: "#d08a3c" },
};
export const inkOf = (paper: Paper, th: Theme): Ink =>
  paper === "skin" ? { bg: th.bg, text: th.text, muted: th.muted, accent: th.accent } : INKS[paper];

export const faceOf = (face: Face): string | undefined =>
  face === "sans" ? undefined
    : face === "serif" ? Platform.select({ ios: "Georgia", android: "serif", default: "Georgia, 'Times New Roman', serif" })
      : Platform.select({ ios: "Menlo", android: "monospace", default: "Consolas, 'Courier New', monospace" });
export const GAPS = [1.35, 1.55, 1.8] as const;
export const PADS = [14, 24, 40] as const;

/** Четыре цвета цитат: видны и на белом, и на чёрном. */
export const MARKS = ["#f5c518", "#4caf7d", "#4a90e2", "#e0609b"] as const;
export const tint = (color: number): string => alpha(MARKS[color] ?? MARKS[0], 0.32);

const one = <T,>(list: readonly T[], v: unknown, def: T): T => (list.includes(v as T) ? (v as T) : def);
export function cleanLook(v: unknown): Look {
  const d = (v && typeof v === "object" ? v : {}) as Partial<Look>;
  return {
    mode: one(MODES, d.mode, LOOK.mode), bold: d.bold === true, info: d.info !== false, paper: one(PAPERS, d.paper, LOOK.paper), face: one(FACES, d.face, LOOK.face),
    gap: one([0, 1, 2] as const, d.gap, LOOK.gap), pad: one([0, 1, 2] as const, d.pad, LOOK.pad),
  };
}

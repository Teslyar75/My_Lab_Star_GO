/** Книга по страницам: разделы, страницы раздела, место чтения. Без React Native.
 *
 * Все строки раздела одной высоты, отступы кратны ей, поэтому страница — просто окно в целое число строк:
 * ни одна строка не разрезается, а текст не нужно мерить по словам. */
import type { BookText, Place } from "./bookModel.ts";

const CHAPTER = /^\s*(глава|часть|книга|пролог|эпилог|розділ|частина|епілог|chapter|part|book|prologue|epilogue|kapitel|teil|buch|chapitre|partie|cap[ií]tulo|parte|capitolo)(?:[^a-zа-яё]|$)/i;
export const isHead = (s: string): boolean => s.length < 70 && (CHAPTER.test(s) || /^[IVXLC]{1,7}\.?$/.test(s));

/** Раздел: строки книги с from по to включительно (номера среди показанных абзацев). */
export type Section = { from: number; to: number; title: string };
/** Больше слов на экран разом не кладём: телефону тяжело. */
export const SECTION_WORDS = 5000;

export function sections(book: BookText, limit = SECTION_WORDS): Section[] {
  const out: Section[] = [];
  let from = 0, title = "", body = false;
  const close = (to: number) => { if (to >= from) out.push({ from, to, title }); from = to + 1; body = false; };
  for (let row = 0; row < book.shown.length; row += 1) {
    const text = book.all[book.shown[row]!]!;
    if (isHead(text)) {
      if (body) { close(row - 1); title = text; }                 // «Часть 1» и «Глава 1» подряд — один раздел
      else title = title && row > from ? `${title}. ${text}` : text;
    } else {
      if (body && book.start[row]! - book.start[from]! >= limit) close(row - 1);
      body = true;
    }
  }
  close(book.shown.length - 1);
  return out;
}

export const sectionAt = (list: Section[], row: number): number => {
  const i = list.findIndex((s) => row <= s.to);
  return i < 0 ? Math.max(0, list.length - 1) : i;
};

/** Где на листе раздела стоит абзац: верх и высота. */
export type Spot = { y: number; h: number };

export const pageCount = (total: number, view: number): number => Math.max(1, Math.ceil((total - 1) / view));

/** Страница, на которой лежит слово абзаца. */
export function pageOf(spot: Spot, part: number, line: number, view: number): number {
  const lines = Math.max(1, Math.round(spot.h / line));
  const y = spot.y + Math.min(lines - 1, Math.floor(part * lines)) * line;
  return Math.max(0, Math.floor((y + 1) / view));
}

/** Что стоит первым на странице: номер абзаца в разделе и его пройденная доля. */
export function topOf(spots: Spot[], page: number, view: number): { index: number; part: number } {
  const top = page * view + 1;
  let index = spots.findIndex((s) => s.y + s.h > top);
  if (index < 0) index = spots.length - 1;
  const s = spots[index]!;
  return { index, part: s.h > 0 ? Math.max(0, Math.min(1, (top - 1 - s.y) / s.h)) : 0 };
}

export const wordsIn = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** Место чтения по доле абзаца и обратно. Округляем вверх: иначе возврат попал бы на прошлую страницу. */
export const placeIn = (block: number, text: string, part: number): Place =>
  ({ block, word: Math.min(wordsIn(text) - 1, Math.ceil(part * wordsIn(text))) });
export const partIn = (text: string, word: number): number => Math.min(1, word / Math.max(1, wordsIn(text)));

/** Сколько минут осталось: от места чтения до конца раздела или книги. */
export const minutesLeft = (words: number, wpm: number): number => Math.max(1, Math.round(words / Math.max(60, wpm)));

/** Поиск по книге: абзацы подряд, регистр и «ё» не важны. */
export type Found = { row: number; before: string; match: string; after: string };
export function findIn(book: BookText, query: string, limit = 60): Found[] {
  const fold = (s: string) => s.toLowerCase().replace(/ё/g, "е");
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const out: Found[] = [];
  for (let row = 0; row < book.shown.length && out.length < limit; row += 1) {
    const text = book.all[book.shown[row]!]!;
    const at = fold(text).indexOf(q);
    if (at < 0) continue;
    const from = Math.max(0, at - 32);
    out.push({
      row, before: (from ? "…" : "") + text.slice(from, at), match: text.slice(at, at + q.length),
      after: text.slice(at + q.length, at + q.length + 60) + (at + q.length + 60 < text.length ? "…" : ""),
    });
  }
  return out;
}

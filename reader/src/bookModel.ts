/** Книга на экране: абзацы без убранных, место чтения и слова для гипердрайва. Без React Native. */
import { splitBlocks, type Range } from "./trim.ts";

/** Место чтения — в полной книге: очистка и возврат его не сбивают. */
export type Place = { block: number; word: number };

export const inRanges = (ranges: Range[], i: number) => ranges.some(([a, b]) => i >= a && i <= b);

export class BookText {
  readonly all: string[];
  /** Номера показанных абзацев в полной книге. */
  readonly shown: number[];
  /** Номер первого слова каждого показанного абзаца. */
  readonly start: number[] = [];
  readonly words: number;
  constructor(text: string, drop: Range[]) {
    this.all = splitBlocks(text).map(([a, b]) => text.slice(a, b).replace(/\s*\n\s*/g, " ").trim());
    const gone = new Uint8Array(this.all.length);
    for (const [a, b] of drop) gone.fill(1, Math.max(0, a), b + 1);
    this.shown = this.all.flatMap((_, i) => (gone[i] ? [] : [i]));
    let n = 0;
    for (const i of this.shown) {
      this.start.push(n);
      n += this.all[i]!.split(/\s+/).length;
    }
    this.words = n;
  }
  /** Строка на экране для места: убранный абзац — ближайший следующий. */
  row(p: Place): number {
    const i = this.shown.findIndex((b) => b >= p.block);
    return i < 0 ? Math.max(0, this.shown.length - 1) : i;
  }
  wordAt(p: Place): number {
    if (!this.shown.length) return 0;
    const r = this.row(p);
    return this.start[r]! + (this.shown[r] === p.block ? p.word : 0);
  }
  placeOf(word: number): Place {
    let lo = 0, hi = this.start.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.start[mid]! <= word) lo = mid;
      else hi = mid - 1;
    }
    return this.shown.length ? { block: this.shown[lo]!, word: Math.max(0, word - this.start[lo]!) } : { block: 0, word: 0 };
  }
  progress(p: Place): number {
    return this.words ? Math.min(1, this.wordAt(p) / this.words) : 0;
  }
  /** Текст для гипердрайва. */
  body(): string {
    return this.shown.map((i) => this.all[i]).join("\n\n");
  }
}

/** Включить или снять один абзац в списке убранных. */
export function toggleBlock(drop: Range[], i: number): Range[] {
  const set = new Set(drop.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k)));
  if (!set.delete(i)) set.add(i);
  return pack([...set]);
}
export function pack(list: number[]): Range[] {
  const out: Range[] = [];
  for (const i of [...new Set(list)].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last[1] === i - 1) last[1] = i;
    else out.push([i, i]);
  }
  return out;
}
export const merge = (a: Range[], b: Range[]): Range[] =>
  pack([...a, ...b].flatMap(([x, y]) => Array.from({ length: y - x + 1 }, (_, k) => x + k)));

/**
 * Что в книге не относится к тексту автора — порт stamina/book_trim.py десктопа.
 * Признаки — тот же book_trim.json, совпадение проверяют общие примеры tests/data_book_trim.json.
 */
import P from "./trimPatterns.ts";

export type Range = [number, number];
export type TrimItem = { kind: string; ranges: Range[]; words: number; preview: string; sure: boolean };
export type TrimPlan = { items: TrimItem[]; by: "ai" | "rules"; blocks: number; words: number };

const I = (s: string) => new RegExp(s, "i");
const STORY = I(P.story), NUMBER = new RegExp(P.number), END = I(P.end), UNSURE = I(P.unsure);
const PUBLISHER = I(P.publisher), PAGE = I(P.page), FOOTNOTE = I(P.footnote);
const KINDS = P.kinds.map(([kind, re]) => [kind!, I(re!)] as const);
const HEAD = 80, LONG = 200, FRONT_CHARS = 80_000, PREVIEW = 160;

export function splitBlocks(text: string): Range[] {
  const groups: Range[] = [];
  const single: Range[] = [];
  let start = -1, end = -1, pos = 0;
  for (const line of text.split("\n")) {
    if (line.trim()) {
      if (start < 0) start = pos;
      end = pos + line.length;
      single.push([pos, end]);
    } else if (start >= 0) {
      groups.push([start, end]);
      start = -1;
    }
    pos += line.length + 1;
  }
  if (start >= 0) groups.push([start, end]);
  return groups.length < 8 && single.length >= 8 ? single : groups;
}

const squeeze = (s: string) => s.trim().split(/\s+/).join(" ");
export const countWords = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

class Book {
  body: string[]; head: string[]; kind: string[]; words: number[]; total: number;
  constructor(text: string) {
    this.body = splitBlocks(text).map(([a, b]) => text.slice(a, b));
    this.head = this.body.map((b) => {
      const s = squeeze(b).replace(/^[*_#=~ ]+|[*_#=~ ]+$/g, "");
      return s.length <= HEAD ? s : "";
    });
    this.kind = this.head.map((h) => (h ? KINDS.find(([, re]) => re.test(h))?.[0] ?? "" : ""));
    this.words = this.body.map(countWords);
    this.total = this.words.reduce((a, b) => a + b, 0);
  }
  sameWord(i: number, j: number) {
    return this.head[i]!.split(" ")[0]!.toLowerCase() === this.head[j]!.split(" ")[0]!.toLowerCase();
  }
  chapter(i: number): boolean {
    const h = this.head[i]!, n = this.body.length;
    if (!h || this.kind[i] || !(STORY.test(h) || NUMBER.test(h))) return false;
    if (i > 1 && i + 1 < n && this.head[i + 1] && STORY.test(this.head[i + 1]!)
      && [i - 1, i - 2].every((k) => this.head[k] && this.sameWord(i, k))) return false;
    for (let j = i + 1; j < Math.min(n, i + 5); j++) {
      if (this.kind[j] || (this.head[j] && STORY.test(this.head[j]!) && this.sameWord(i, j))) return false;
      if (this.body[j]!.length >= LONG) return true;
    }
    return false;
  }
  item(kind: string, ranges: Range[], sure: boolean): TrimItem {
    let words = 0;
    for (const [a, b] of ranges) for (let i = a; i <= b; i++) words += this.words[i]!;
    const [a, b] = ranges[0]!;
    const shown = this.body.slice(a, Math.min(b, a + 5) + 1).map(squeeze).join(" ");
    return { kind, ranges, words, preview: shown.length > PREVIEW ? shown.slice(0, PREVIEW) + "…" : shown, sure };
  }
  sections(a: number, b: number, first: string): TrimItem[] {
    const cuts = [a];
    for (let i = a + 1; i <= b; i++) if (this.kind[i]) cuts.push(i);
    const out: TrimItem[] = [];
    cuts.forEach((start, n) => {
      const stop = (cuts[n + 1] ?? b + 1) - 1;
      let kind = this.kind[start]!;
      let sure = !!kind && !UNSURE.test(this.head[start]!);
      if (!kind) {
        const legal = this.body.slice(start, stop + 1).some((x) => PUBLISHER.test(x));
        [kind, sure] = legal ? ["publisher", true] : [first, false];
      }
      if (kind === "contents") {
        let last = start;
        while (last < stop && this.body[last + 1]!.length < LONG) last++;
        if (last === start && stop > start) last = start + 1;
        out.push(this.item(kind, [[start, last]], true));
        if (last < stop) out.push(this.item("other", [[last + 1, stop]], false));
      } else out.push(this.item(kind, [[start, stop]], sure));
    });
    return out;
  }
  edge(): number {
    const n = this.body.length;
    const limit = Math.min(FRONT_CHARS, Math.floor(this.body.reduce((s, b) => s + b.length, 0) / 4));
    let size = 0;
    for (let i = 0; i < n; i++) if ((size += this.body[i]!.length) > limit) return Math.max(i, Math.min(12, Math.floor(n / 3)));
    return Math.floor(n / 3);
  }
  inner(): TrimItem[] {
    let pages = this.body.flatMap((b, i) => (b.length < 24 && PAGE.test(b.trim()) ? [i] : []));
    if (pages.length >= 5) {
      const gaps = pages.slice(1).map((b, k) => this.words.slice(pages[k]!, b).reduce((x, y) => x + y, 0)).sort((x, y) => x - y);
      if (gaps[Math.floor(gaps.length / 2)]! > 700) pages = [];
    } else if (!pages.every((i) => /[a-zа-яёіїєґà-ÿ\-–—[(]/i.test(this.body[i]!))) pages = [];
    const found = new Set(pages);
    this.body.forEach((b, i) => FOOTNOTE.test(b.trim()) && found.add(i));
    const list = [...found].sort((x, y) => x - y);
    return list.length ? [this.item("pages", list.map((i): Range => [i, i]), true)] : [];
  }
  rules(): TrimItem[] {
    const n = this.body.length;
    if (n < 6) return [];
    const edge = this.edge();
    const out: TrimItem[] = [];
    let start = -1;
    for (let i = 0; i <= edge && start < 0; i++) if (this.chapter(i)) start = i;
    if (start > 0) out.push(...this.sections(0, start - 1, "title"));
    else if (start < 0) {
      for (let i = 0; i <= edge; i++) {
        let stop = 0;
        for (let j = i + 1; j <= edge && !stop; j++) if (this.kind[j]) stop = j;
        if (this.kind[i] === "contents") out.push(...this.sections(i, edge, "other").filter((x) => x.kind === "contents").slice(0, 1));
        else if (this.kind[i] && stop) out.push(...this.sections(i, stop - 1, "other"));
        else if (i < 12 && PUBLISHER.test(this.body[i]!)) out.push(this.item("publisher", [[i, i]], true));
      }
    }
    const low = Math.max(start + 1, n - Math.max(edge * 2, 12), Math.floor(n / 2));
    let tail = -1;
    for (let i = low; i < n && tail < 0; i++) {
      if (this.head[i] && END.test(this.head[i]!)) { tail = i + 1; break; }
      if (this.kind[i]) {
        let more = false;
        for (let j = i + 1; j < n && !more; j++) more = this.chapter(j);
        if (!more) tail = i;
      }
    }
    for (let i = Math.max(low, n - 12); i < n && tail < 0; i++) if (PUBLISHER.test(this.body[i]!)) tail = i;
    if (tail >= 0 && tail < n) out.push(...this.sections(tail, n - 1, "other"));
    return out;
  }
}

export function plan(text: string): TrimPlan {
  const book = new Book(text);
  const items = book.rules();
  const taken = new Set(items.flatMap((x) => x.ranges.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k))));
  for (const x of book.inner()) {
    const left = x.ranges.filter(([a]) => !taken.has(a));
    if (left.length) items.push(book.item(x.kind, left, x.sure));
  }
  if (items.reduce((n, x) => n + (x.sure ? x.words : 0), 0) > book.total * 0.5) items.forEach((x) => { x.sure = false; });
  return { items, by: "rules", blocks: book.body.length, words: book.total };
}

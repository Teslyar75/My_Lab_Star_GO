/**
 * Перевод слов на язык интерфейса — как «Гипердрайв» на компьютере (stamina/speedread/reader.py).
 * Внутри программы переводит она сама (кэш и сеть у неё), на телефоне — тот же Google, что у UPLINK.
 * Без React Native: проверяется в tests/translate.test.ts.
 */
import { voiceLang } from "./sentences.ts";

export type Pair = { src: string; dst: string };
type Load = (words: string[], pair: Pair) => Promise<Record<string, string>>;

/** Язык книги — по алфавиту и подписи; null — книга уже на языке интерфейса, переводить нечего. */
export function pairOf(sample: string, bookLang: string, ui: string): Pair | null {
  const src = voiceLang(sample, bookLang).slice(0, 2);
  return src === ui ? null : { src, dst: ui };
}

/** Кадр без кавычек и знаков по краям: короткий ключ, один и тот же в начале и в конце фразы. */
export const bare = (s: string): string => s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/\s+/g, " ");

/** Слова и то, что между ними: чётные куски — промежутки, нечётные — слова. */
export const wordsOf = (s: string): string[] => s.split(/(\p{L}+(?:['’-]\p{L}+)*)/u);

const timed = async (url: string, init?: RequestInit): Promise<unknown> => {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetch(url, { ...init, signal: ac.signal });
    if (!r.ok) throw new Error(`http_${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
};

const google = async (text: string, { src, dst }: Pair): Promise<string> => {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=${src}&tl=${dst}&q=${encodeURIComponent(text)}`;
  const rows = ((await timed(url, { credentials: "omit" })) as [([string] | null)[] | null])[0] ?? [];
  return rows.map((r) => r?.[0] ?? "").join("");
};
/** Пачка одной строкой на слово; строки разъехались — спрашиваем по одному. */
export const direct: Load = async (words, pair) => {
  let got = (await google(words.join("\n"), pair)).split("\n").map((x) => x.trim());
  if (got.length !== words.length) got = await Promise.all(words.map((w) => google(w, pair)));
  return Object.fromEntries(words.map((w, i) => [w, got[i]!]));
};
/** Сервер программы; без входа или без сети у него — напрямую. */
export const viaHost: Load = async (words, pair) => {
  try {
    const body = JSON.stringify({ words, ...pair });
    const r = (await timed("/api/reader/word-tr-batch", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body })) as { tr?: Record<string, string> };
    const tr = r.tr ?? {};
    if (Object.keys(tr).length) return Object.fromEntries(words.map((w) => [w, tr[w] ?? tr[w.toLowerCase()] ?? ""]));
  } catch {
    /* напрямую */
  }
  return direct(words, pair);
};

const KEEP = 4000;
const RETRY_MS = 5000;

/** Запас переводов: один запрос в полёте, свежие слова первыми. */
export class Words {
  private readonly known = new Map<string, string>();
  private next: string[] = [];
  private busy = false;
  private wait = 0;
  /** Последний запрос не удался. */
  failed = false;
  private readonly load: Load;
  readonly pair: Pair;
  private readonly changed: () => void;
  constructor(load: Load, pair: Pair, changed: () => void) {
    this.load = load;
    this.pair = pair;
    this.changed = changed;
  }
  get(word: string): string | undefined {
    return this.known.get(word);
  }
  /** Нужны эти слова (текущее и ближайшие); прежняя очередь уже не нужна. */
  want(words: string[]): void {
    this.next = [...new Set(words)].filter((w) => w && !this.known.has(w)).slice(0, 40);
    void this.run();
  }
  private async run(): Promise<void> {
    if (this.busy || !this.next.some((w) => !this.known.has(w)) || Date.now() < this.wait) return;
    this.busy = true;
    const batch = this.next.filter((w) => !this.known.has(w));     // часть пришла, пока очередь ждала
    this.next = [];
    try {
      const got = await this.load(batch, this.pair);
      if (this.known.size > KEEP) this.known.clear();
      for (const w of batch) this.known.set(w, got[w] ?? "");
      this.failed = false;
    } catch {
      this.failed = true;
      this.wait = Date.now() + RETRY_MS;
    }
    this.busy = false;
    this.changed();
    void this.run();
  }
}

/**
 * Откуда берутся книги. Внутри программы — через её сервер (каталог, полка, PDF), на телефоне —
 * сразу с Project Gutenberg. Адреса одни у сайта, GO-версий и десктопа.
 */
import { isEmbedded } from "./host";
import { bookText, decodeText, LOCAL_TYPES, stripGutenberg } from "./formats";
import type { Picked } from "./files";

export type CatalogBook = { id: number; title: string; author: string; lang: string };
export type HostBook = { id: number | string; title: string; author: string; lang: string; words: number };

async function get<T>(url: string, init?: RequestInit, ms = 25_000): Promise<T> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { credentials: url.startsWith("/") ? "include" : "omit", ...init, signal: ac.signal });
    if (!r.ok) throw new Error(`http_${r.status}`);
    return (await r.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}
const post = <T>(url: string, body: unknown, ms?: number) =>
  get<T>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, ms);

type Row = Record<string, unknown>;
function catalogRow(r: Row): CatalogBook {
  const authors = r.authors;
  const author = typeof authors === "string" ? authors
    : Array.isArray(authors) ? authors.map((a) => String((a as Row).name ?? "")).filter(Boolean).join("; ") : String(r.author ?? "");
  const langs = r.languages;
  return {
    id: Number(r.gutenberg_id ?? r.id),
    title: String(r.title ?? "—"),
    author,
    lang: String((Array.isArray(langs) ? langs[0] : r.lang) ?? "en"),
  };
}

/** Проверенная классика: видна сразу и когда каталог не отвечает. */
export const CLASSICS: CatalogBook[] = ([
  [11, "Alice's Adventures in Wonderland", "Lewis Carroll"], [1342, "Pride and Prejudice", "Jane Austen"],
  [1661, "The Adventures of Sherlock Holmes", "Arthur Conan Doyle"], [84, "Frankenstein", "Mary Shelley"],
  [5200, "Metamorphosis", "Franz Kafka"], [345, "Dracula", "Bram Stoker"], [35, "The Time Machine", "H. G. Wells"],
  [36, "The War of the Worlds", "H. G. Wells"], [174, "The Picture of Dorian Gray", "Oscar Wilde"],
  [120, "Treasure Island", "Robert Louis Stevenson"], [43, "Dr. Jekyll and Mr. Hyde", "Robert Louis Stevenson"],
  [46, "A Christmas Carol", "Charles Dickens"], [215, "The Call of the Wild", "Jack London"],
  [55, "The Wonderful Wizard of Oz", "L. Frank Baum"], [74, "The Adventures of Tom Sawyer", "Mark Twain"],
  [2554, "Crime and Punishment", "Fyodor Dostoevsky"],
] as const).map(([id, title, author]) => ({ id, title, author, lang: "en" }));

export async function catalog(q: string, lang: string): Promise<CatalogBook[]> {
  const query = new URLSearchParams(lang ? { languages: lang } : {});
  let url: string;
  if (isEmbedded()) {
    if (q) query.set("q", q);
    else if (!lang) query.set("languages", "");
    url = `/api/catalog/gutenberg/${q ? "search" : "popular"}?${query}`;
  } else {
    query.set(q ? "search" : "sort", q || "popular");
    url = `https://gutendex.com/books/?${query}`;
  }
  const page = await get<{ results?: Row[] }>(url);
  return (page.results ?? []).map(catalogRow).filter((b) => b.id > 0);
}

export async function downloadBook(b: CatalogBook): Promise<string> {
  if (isEmbedded()) {
    const made = await post<{ text_id: number }>("/api/catalog/gutenberg/import", { gutenberg_id: b.id, title: b.title, lang: b.lang }, 90_000);
    return hostText(made.text_id);
  }
  for (const url of [`https://www.gutenberg.org/cache/epub/${b.id}/pg${b.id}.txt`, `https://www.gutenberg.org/ebooks/${b.id}.txt.utf-8`]) {
    try {
      const r = await fetch(url);
      const text = r.ok ? stripGutenberg(decodeText(new Uint8Array(await r.arrayBuffer()))) : "";
      if (text.length > 200 && !/^\s*<(!doctype|html)/i.test(text)) return text; // на профилактике отдают страницу вместо книги
    } catch {
      /* следующий адрес */
    }
  }
  throw new Error("download");
}
/** Страница книги: в браузере телефона Gutenberg не даёт скачать текст напрямую. */
export const bookPage = (b: CatalogBook) => `https://www.gutenberg.org/ebooks/${b.id}`;

// ---------------------------------------------------------------- полка программы
export async function hostShelf(): Promise<HostBook[]> {
  const rows = await get<Row[]>("/api/library");
  return rows.filter((r) => !r.bilingual).map((r) => ({
    id: r.text_id as number | string, title: String(r.title ?? "—"), author: String(r.author ?? ""), lang: String(r.lang ?? ""), words: Number(r.words) || 0,
  }));
}
export const hostText = async (id: number | string) =>
  (await get<{ body: string }>(`/api/texts/${id}/content`, undefined, 60_000)).body;
export const toHostShelf = (title: string, lang: string, content: string) =>
  post<{ id: number | string }>("/api/texts", { title, lang: lang || "und", content }, 90_000);

/** Текст файла. PDF и DOCX разбирает программа; на телефоне — txt, md, html, fb2, epub. */
export async function fileText(f: Picked): Promise<string> {
  if (!LOCAL_TYPES.test(f.name) && isEmbedded() && f.file) {
    const form = new FormData();
    form.append("file", f.file, f.name);
    return (await get<{ text: string }>("/api/texts/extract", { method: "POST", body: form }, 120_000)).text;
  }
  return bookText(f.name, await f.bytes());
}

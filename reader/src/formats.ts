/** Книга из файла без сервера: txt, md, html, fb2, epub (как backend/app/book_formats.py). Без React Native. */
import { unzipSync } from "fflate";

const CP1251 =
  "ЂЃ‚ѓ„…†‡€‰Љ‹ЊЌЋЏђ‘’“”•–—\u0098™љ›њќћџ\u00a0ЎўЈ¤Ґ¦§Ё©Є«¬\u00ad®Ї°±Ііґµ¶·ё№є»јЅѕїАБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюя";
const EPUB_LIMIT = 80 * 1024 * 1024;

/** null — это не UTF-8. Свой разбор: на телефоне TextDecoder знает не все режимы. */
function utf8(b: Uint8Array): string | null {
  const out: string[] = [];
  let buf: number[] = [];
  let i = b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? 3 : 0;
  while (i < b.length) {
    const c = b[i]!;
    const n = c < 0x80 ? 0 : c >= 0xc2 && c < 0xe0 ? 1 : c >= 0xe0 && c < 0xf0 ? 2 : c >= 0xf0 && c < 0xf5 ? 3 : -1;
    if (n < 0 || i + n >= b.length + (n ? 0 : 1)) return null;
    let code = n === 0 ? c : c & (0x3f >> n);
    for (let k = 1; k <= n; k++) {
      const x = b[i + k]!;
      if ((x & 0xc0) !== 0x80) return null;
      code = (code << 6) | (x & 0x3f);
    }
    i += n + 1;
    if (code > 0xffff) buf.push(0xd800 + ((code - 0x10000) >> 10), 0xdc00 + ((code - 0x10000) & 0x3ff));
    else buf.push(code);
    if (buf.length > 8000) {
      out.push(String.fromCharCode(...buf));
      buf = [];
    }
  }
  out.push(String.fromCharCode(...buf));
  return out.join("");
}

function utf16(b: Uint8Array, little: boolean): string {
  const out: string[] = [];
  for (let i = 2; i + 1 < b.length; i += 2) out.push(String.fromCharCode(little ? b[i]! | (b[i + 1]! << 8) : (b[i]! << 8) | b[i + 1]!));
  return out.join("");
}

export function decodeText(b: Uint8Array): string {
  const wide = (b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff);
  let text = wide ? utf16(b, b[0] === 0xff) : utf8(b);
  if (text === null) {
    const out: string[] = [];
    for (const c of b) out.push(c < 0x80 ? String.fromCharCode(c) : CP1251[c - 0x80]!);
    text = out.join("");
  }
  return text.replace(/\r\n?/g, "\n");
}

export function stripGutenberg(text: string): string {
  const s = /^.*\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG E-?BOOK[^\n]*$/im.exec(text);
  if (!s) return text;
  const body = text.slice(s.index + s[0].length);
  const e = /^.*(?:\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG E-?BOOK|End of (?:the )?Project Gutenberg'?s?\b)[^\n]*$/im.exec(body);
  return (e ? body.slice(0, e.index) : body).replace(/^\n+|\n+$/g, "") + "\n";
}

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", laquo: "«", raquo: "»",
  ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", bdquo: "„", shy: "", copy: "©",
};
const entities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, c: string) => {
    if (c[0] !== "#") return NAMED[c.toLowerCase()] ?? all;
    const n = /^#x/i.test(c) ? parseInt(c.slice(2), 16) : Number(c.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });

export function htmlToText(src: string): string {
  const s = src
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(?:\w+:)?(script|style|head|binary|noscript)\b[\s\S]*?<\/(?:\w+:)?\1\s*>/gi, "")
    .replace(/<\/?(?:\w+:)?(?:p|div|br|h[1-6]|li|tr|section|blockquote|title|v|stanza|subtitle|empty-line|pre)\b[^>]*>/gi, "\n\n")
    .replace(/<[^>]*>/g, "");
  return entities(s).split(/\n\s*\n/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n\n") + "\n";
}

function epub(b: Uint8Array): string {
  let size = 0;
  const files = unzipSync(b, {
    filter: (f) => {
      if ((size += f.originalSize) > EPUB_LIMIT) throw new Error("too_big"); // защита от «бомбы» в архиве
      return /\.(x?html?|xml|opf|ncx)$/i.test(f.name);
    },
  });
  const read = (name: string) => (files[name] ? decodeText(files[name]!) : "");
  const opfPath = /full-path="([^"]+)"/.exec(read("META-INF/container.xml"))?.[1];
  if (!opfPath) throw new Error("bad_file");
  const opf = read(opfPath);
  const dir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";
  const href = new Map<string, string>();
  for (const [tag] of opf.matchAll(/<(?:\w+:)?item\b[^>]*>/g)) {
    const id = /\bid="([^"]+)"/.exec(tag)?.[1];
    const to = /\bhref="([^"]+)"/.exec(tag)?.[1];
    if (id && to) href.set(id, to);
  }
  const join = (rel: string) => {
    const out: string[] = [];
    for (const p of (dir + decodeURIComponent(entities(rel).split("#")[0]!)).split("/")) p === ".." ? out.pop() : p !== "." && out.push(p);
    return out.join("/");
  };
  return [...opf.matchAll(/<(?:\w+:)?itemref\b[^>]*\bidref="([^"]+)"/g)]
    .map((m) => href.get(m[1]!)).filter((x): x is string => !!x)
    .map((x) => htmlToText(read(join(x))).trim()).filter(Boolean).join("\n\n") + "\n";
}

export const LOCAL_TYPES = /\.(txt|text|md|html?|xhtml|fb2|epub)$/i;

/** Текст книги. Ошибки: unsupported, bad_file, too_big, empty. */
export function bookText(name: string, bytes: Uint8Array): string {
  if (!LOCAL_TYPES.test(name)) throw new Error("unsupported");
  let text: string;
  if (/\.epub$/i.test(name)) {
    try {
      text = epub(bytes);
    } catch (e) {
      throw new Error(e instanceof Error && e.message === "too_big" ? "too_big" : "bad_file");
    }
  } else {
    text = decodeText(bytes);
    if (/\.(html?|xhtml|fb2)$/i.test(name)) text = htmlToText(text);
  }
  text = stripGutenberg(text);
  if (!text.trim()) throw new Error("empty");
  return text;
}

/** Название и автор: «Автор - Название.fb2» или первая короткая строка. */
export function guessTitle(name: string, text: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/_/g, " ").trim();
  if (base && !/^(pg)?\d+(-\d+)?$|^(book|document|download)/i.test(base)) return base.slice(0, 120);
  return text.split("\n").map((x) => x.trim()).find((x) => x && x.length <= 80) ?? (base || "—");
}

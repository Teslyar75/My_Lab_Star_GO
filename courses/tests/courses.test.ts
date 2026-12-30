import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Book, fold, key, plain, type Handbook } from "../src/content.ts";
import { STR } from "../src/i18n.ts";
import { inline, parse } from "../src/markdown.ts";

const book = new Book(JSON.parse(readFileSync(new URL("../src/data/handbook.json", import.meta.url), "utf8")) as Handbook);

test("в справочнике все курсы: уроки, статьи глубже, словарик и названия на семи языках", () => {
  assert.equal(book.courses.length, 15);
  for (const c of book.courses) {
    assert.ok(c.lessons.length >= 7 && c.extra.length >= 4 && c.terms.length >= 10, c.id);
    assert.deepEqual(Object.keys(c.title).sort(), ["de", "en", "es", "fr", "it", "ru", "uk"]);
    const ids = book.articles(c.id).map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length, c.id);
    for (const a of book.articles(c.id)) assert.ok(a.title && a.text.length > 250, `${c.id}/${a.id}`);
  }
});

test("на телефоне только теория: ни заданий, ни учебных стендов", () => {
  for (const c of book.courses) for (const a of book.articles(c.id)) {
    assert.doesNotMatch(a.text, /%%|^>> |^\(\*\)|учебн\S* (сеть|сети|база|движ|сервер)|тренажёр|кнопк\S+ «(Проверить|Выполнить)»/im, `${c.id}/${a.id}`);
  }
});

test("разметка разобрана вся: ни одного незакрытого блока и лишней звёздочки", () => {
  for (const c of book.courses) for (const a of book.articles(c.id)) {
    assert.equal((a.text.match(/^```/gm) ?? []).length % 2, 0, `${c.id}/${a.id}: код не закрыт`);
    for (const b of parse(a.text)) {
      if (b.kind === "table") for (const r of b.rows) assert.equal(r.length, b.head.length, `${c.id}/${a.id}: таблица`);
      const spans = b.kind === "code" ? [] : b.kind === "table" ? [b.head, ...b.rows].flat(2) : b.spans;
      for (const s of spans) if (s.kind !== "code") assert.doesNotMatch(s.text, /\*\*|`/, `${c.id}/${a.id}: ${s.text}`);
    }
  }
  assert.deepEqual(inline("это *важно* и **`x`**, но 2 * 3 * 4"), [{ text: "это " }, { kind: "i", text: "важно" }, { text: " и " }, { kind: "b", text: "x" }, { text: ", но 2 * 3 * 4" }]);
  assert.deepEqual(parse("```\na\n\tb\n```\n1. раз\n- два\n| x |\n|---|\n| y |").map((b) => b.kind), ["code", "li", "li", "table"]);
});

test("поиск: каждое слово, «ё» и регистр не важны, название важнее", () => {
  const first = (q: string) => { const h = book.search(q)[0]; return h && key(h); };
  assert.equal(first("LEFT JOIN"), "sql/leftjoin");
  assert.equal(first("dns"), "networks/dns");
  assert.equal(first("ДЕЙКСТРА"), "algorithms/dijkstra");
  assert.deepEqual(book.search("счетчик").map(key), book.search("счётчик").map(key));
  assert.ok(book.search("горутина канал").every((h) => { const a = book.article(h)!; const t = fold(a.title + plain(a.text)); return t.includes("горутина") && t.includes("канал"); }));
  assert.deepEqual([book.search(""), book.search("а"), book.search("ъъъъ")], [[], [], []]);
});

test("листание: вперёд через уроки в статьи, за краем ничего", () => {
  const c = book.course("networks")!;
  assert.deepEqual(book.near({ course: "networks", article: c.lessons.at(-1)!.id }, 1), { course: "networks", article: c.extra[0]!.id });
  assert.equal(book.near({ course: "networks", article: c.lessons[0]!.id }, -1), null);
  assert.equal(book.near({ course: "networks", article: "нет такой" }, 1), null);
});

test("подписи есть на семи языках", () => {
  for (const [lang, rows] of Object.entries(STR)) for (const k of Object.keys(STR.ru)) assert.ok(k in rows && (k === "ruOnly" || rows[k as keyof typeof rows]), `${lang}.${k}`);
});

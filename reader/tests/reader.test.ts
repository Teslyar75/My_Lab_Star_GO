import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { BookText, merge, toggleBlock } from "../src/bookModel.ts";
import { bookText, decodeText, guessTitle, htmlToText } from "../src/formats.ts";
import { frameAt, tokenize } from "../src/rsvp.ts";
import { plan } from "../src/trim.ts";
import patterns from "../src/trimPatterns.ts";

const DATA = JSON.parse(readFileSync(new URL("./data_book_trim.json", import.meta.url), "utf8"));

test("лишнее находится так же, как на десктопе, сайте и в GO", () => {
  for (const c of DATA.cases) assert.deepEqual(plan(c.text), c.plan);
});

test("признаки — те же, что на десктопе", () => {
  assert.deepEqual(patterns, JSON.parse(readFileSync(new URL("./book_trim.json", import.meta.url), "utf8")));
});

test("файлы: utf-8, cp1251, utf-16, html, fb2, epub", () => {
  assert.equal(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...strToU8("Привет 😀\r\nмир")])), "Привет 😀\nмир");
  assert.equal(decodeText(new Uint8Array([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2, 0x20, 0xb8])), "Привет ё");
  assert.equal(decodeText(new Uint8Array([0xff, 0xfe, 0x1f, 0x04, 0x21, 0x00])), "П!");
  assert.equal(htmlToText("<head><title>x</title></head><h1>Глава&nbsp;1</h1><p>Раз,\n два&#8230;</p><script>1<2</script>"), "Глава 1\n\nРаз, два…\n");
  assert.equal(bookText("k.fb2", strToU8('<?xml version="1.0" encoding="utf-8"?><FictionBook><body><section><title><p>Один</p></title><p>Текст</p></section></body><binary id="i">AAAA</binary></FictionBook>')), "Один\n\nТекст\n");
  const epub = zipSync({
    "META-INF/container.xml": strToU8('<rootfile full-path="OEBPS/c.opf"/>'),
    "OEBPS/c.opf": strToU8('<item id="b" href="t/2.xhtml"/><item id="a" href="t/1%20a.xhtml"/><itemref idref="a"/><itemref idref="b"/>'),
    "OEBPS/t/1 a.xhtml": strToU8("<body><p>Первая</p></body>"),
    "OEBPS/t/2.xhtml": strToU8("<body><p>Вторая</p></body>"),
  });
  assert.equal(bookText("k.epub", epub), "Первая\n\nВторая\n");
  assert.throws(() => bookText("k.epub", strToU8("не архив")), /bad_file/);
  assert.throws(() => bookText("k.pdf", strToU8("x")), /unsupported/);
  assert.throws(() => bookText("k.txt", strToU8("  \n")), /empty/);
  assert.equal(guessTitle("Петров - Дорога.fb2", ""), "Петров - Дорога");
  assert.equal(guessTitle("pg1342.txt", "\nPride and Prejudice\n\nText"), "Pride and Prejudice");
});

test("место чтения переживает очистку и возврат", () => {
  const text = "Вступ раз два\n\nГлава 1\n\nОдин два\nтри\n\nЧетыре пять";
  const full = new BookText(text, []);
  assert.deepEqual([full.words, full.shown.length], [10, 4]);
  const at = full.placeOf(6);
  assert.deepEqual(at, { block: 2, word: 1 });
  const cut = new BookText(text, [[0, 1]]);
  assert.equal(cut.wordAt(at), 1);
  assert.deepEqual(cut.placeOf(1), at);
  assert.equal(cut.wordAt({ block: 0, word: 2 }), 0);
  assert.equal(cut.body(), "Один два три\n\nЧетыре пять");
  assert.equal(tokenize(cut.body()).length, cut.words);
  assert.equal(new BookText(text, [[0, 3]]).words, 0);
  assert.equal(new BookText("", []).wordAt({ block: 5, word: 5 }), 0);
});

test("ручная правка: абзацы по одному и вместе с находками", () => {
  let drop = toggleBlock([[2, 4]], 3);
  assert.deepEqual(drop, [[2, 2], [4, 4]]);
  drop = toggleBlock(drop, 3);
  assert.deepEqual(drop, [[2, 4]]);
  assert.deepEqual(merge([[0, 1], [7, 7]], [[1, 3]]), [[0, 3], [7, 7]]);
});

test("гипердрайв: кадр не выходит за предложение", () => {
  const w = tokenize("Раз два. Три четыре пять");
  assert.deepEqual(frameAt(w, 0, 3), [0, 1]);
  assert.deepEqual(frameAt(w, 2, 2), [2, 3]);
});

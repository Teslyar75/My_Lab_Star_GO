import assert from "node:assert/strict";
import test from "node:test";
import { BookText } from "../src/bookModel.ts";
import { addSeconds, dayKey, isDays, streak, week, type Days } from "../src/habit.ts";
import { findIn, minutesLeft, pageCount, pageOf, partIn, placeIn, sectionAt, sections, topOf, wordsIn, type Spot } from "../src/pages.ts";
import { bionic, sentences, voiceLang } from "../src/sentences.ts";

const para = (n: number, w = "слово") => Array.from({ length: n }, () => w).join(" ") + ".";

test("разделы: главы, двойной заголовок и слишком длинная глава", () => {
  const b = new BookText(["Предисловие автора.", "Часть 1", "Глава 1", para(30), para(30), "Глава 2", para(40), para(40), para(40)].join("\n\n"), []);
  assert.deepEqual(sections(b).map((s) => [s.from, s.to, s.title]), [[0, 0, ""], [1, 4, "Часть 1. Глава 1"], [5, 8, "Глава 2"]]);
  assert.deepEqual(sections(b, 60).map((s) => [s.from, s.to]), [[0, 0], [1, 4], [5, 7], [8, 8]]);
  const all = sections(b, 60);
  for (let row = 0; row < b.shown.length; row += 1) { const s = all[sectionAt(all, row)]!; assert.ok(row >= s.from && row <= s.to); }
  assert.deepEqual(sections(new BookText("", [])), []);
});

test("страницы: ни строка, ни место чтения не теряются", () => {
  const line = 25, view = 10 * line;
  const texts = [para(5), para(300), para(80), para(7)];
  let y = 0;
  const spots: Spot[] = texts.map((t) => { const h = Math.ceil(wordsIn(t) / 8) * line; const s = { y, h }; y += h; return s; });
  const pages = pageCount(y, view);
  assert.equal(pages, Math.ceil(y / view));
  for (let p = 0; p < pages; p += 1) {
    const { index, part } = topOf(spots, p, view);
    const place = placeIn(index, texts[index]!, part);
    assert.equal(pageOf(spots[index]!, partIn(texts[index]!, place.word), line, view), p, `страница ${p}`);
  }
  assert.equal(pageCount(0, view), 1);
});

test("поиск по книге и остаток времени", () => {
  const b = new BookText("Ёлка стояла в углу.\n\nПод ёлкой лежал подарок.\n\nКонец.", []);
  assert.deepEqual(findIn(b, "ЕЛК").map((f) => [f.row, f.match]), [[0, "Ёлк"], [1, "ёлк"]]);
  assert.deepEqual(findIn(b, "е"), []);
  assert.equal(minutesLeft(1000, 200), 5);
  assert.equal(minutesLeft(3, 200), 1);
});

test("предложения складываются обратно в абзац", () => {
  for (const [text, n] of [
    ["Раз. Два! Три?.. Четыре", 4], ["«Стой!» — крикнул он. И замолчал.", 2], ["Приехал А. С. Пушкин в г. Москву. Был вечер.", 2],
    ["Mr. Smith went home. It was 3.5 miles.", 2], ["Без точки", 1], ["", 0],
  ] as const) {
    const s = sentences(text);
    assert.equal(s.join(""), text);
    assert.equal(s.length, n, JSON.stringify(s));
  }
  assert.deepEqual([voiceLang("Привет, мир", "en"), voiceLang("Їжак і ґава", ""), voiceLang("Guten Tag", "de"), voiceLang("Hello", "")], ["ru-RU", "uk-UA", "de-DE", "en-US"]);
});

test("цель и серия: сегодняшний день серию не рвёт", () => {
  const now = new Date(2026, 11, 30, 22);
  let days: Days = {};
  for (const back of [1, 2, 3, 5]) days = addSeconds(days, new Date(2026, 11, 30 - back, 12), 20 * 60);
  assert.equal(streak(days, now, 20), 3);
  days = addSeconds(days, now, 19 * 60);
  assert.equal(streak(days, now, 20), 3);
  days = addSeconds(days, now, 60);
  assert.equal(streak(days, now, 20), 4);
  assert.deepEqual(week(days, now).map((d) => d.min), [0, 20, 0, 20, 20, 20, 20]);
  assert.equal(dayKey(week(days, now)[6]!.day), "2026-12-30");
  assert.ok(isDays(days) && !isDays({ x: 1 }) && !isDays(null));
});

test("опорные буквы: слова не портятся, начало жирное", () => {
  for (const s of ["Привет, мир! Это 42.", "«Да»", "", "—"]) assert.equal(bionic(s).join(""), s);
  assert.deepEqual(bionic("Привет, мир"), ["", "При", "вет, ", "м", "ир"]);
  assert.deepEqual(bionic("«Да»").filter((_, i) => i % 2), ["Д"]);
});

import assert from "node:assert/strict";
import test from "node:test";
import { bare, direct, pairOf, viaHost, Words, wordsOf } from "../src/translate.ts";

const tick = () => new Promise((r) => setTimeout(r, 5));

test("направление: с языка книги на язык интерфейса", () => {
  assert.deepEqual(pairOf("The old man", "en", "ru"), { src: "en", dst: "ru" });
  assert.deepEqual(pairOf("Der alte Mann", "de", "uk"), { src: "de", dst: "uk" });
  assert.deepEqual(pairOf("Старый паромщик", "", "en"), { src: "ru", dst: "en" });
  assert.equal(pairOf("Старый паромщик", "", "ru"), null);
});

test("слово без знаков по краям, абзац по словам", () => {
  assert.equal(bare("«Hello,"), "Hello");
  assert.equal(bare("isn’t  it?”"), "isn’t it");
  assert.equal(bare("—"), "");
  const parts = wordsOf("It isn’t late.");
  assert.equal(parts.join(""), "It isn’t late.");
  assert.deepEqual(parts.filter((_, i) => i % 2), ["It", "isn’t", "late"]);
});

test("запас: повторы не спрашиваем, старая очередь не нужна, после отказа — пауза", async () => {
  const asked: string[][] = [];
  let ok = true, changes = 0;
  const w = new Words(async (words) => { asked.push(words); await tick(); if (!ok) throw new Error(); return Object.fromEntries(words.map((x) => [x, x.toUpperCase()])); }, { src: "en", dst: "ru" }, () => { changes += 1; });
  w.want(["a", "b", "a", ""]);
  w.want(["c"]);
  w.want(["b", "d"]);
  await tick(); await tick(); await tick();
  assert.deepEqual(asked, [["a", "b"], ["d"]]);
  assert.deepEqual([w.get("a"), w.get("c"), w.get("d")], ["A", undefined, "D"]);
  ok = false;
  w.want(["e"]);
  await tick(); await tick();
  w.want(["f"]);
  await tick();
  assert.equal(w.failed, true);
  assert.equal(asked.length, 3);
  assert.equal(changes, 3);
});

test("сервер программы, а без входа — напрямую; разъехавшиеся строки — по одной", async () => {
  const real = globalThis.fetch;
  const urls: string[] = [];
  let host: unknown = { tr: { house: "дом" } };
  globalThis.fetch = (async (url: string) => {
    urls.push(String(url));
    if (String(url).startsWith("/api")) return new Response(JSON.stringify(host), { status: host ? 200 : 401 });
    const q = new URL(url).searchParams.get("q")!;
    return new Response(JSON.stringify([q.includes("\n") ? [["слиплось"]] : [[`<${q}>`], null]]));
  }) as typeof fetch;
  try {
    assert.deepEqual(await viaHost(["House"], { src: "en", dst: "ru" }), { House: "дом" });
    host = null;
    assert.deepEqual(await viaHost(["a", "b"], { src: "en", dst: "ru" }), { a: "<a>", b: "<b>" });
    assert.equal(urls.filter((u) => u.includes("translate.googleapis.com")).length, 3);
    assert.deepEqual(await direct(["x"], { src: "en", dst: "ru" }), { x: "<x>" });
  } finally {
    globalThis.fetch = real;
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { readTitle, titleFromBlock, youtubeUrl } from "../src/icy.ts";
import { cards, rankWaves } from "../src/stations.ts";
import { LANGS, t } from "../src/i18n.ts";

const bytes = (s: string) => new TextEncoder().encode(s);

test("название трека: апостроф, кириллица, latin-1, пустышки", () => {
  assert.equal(titleFromBlock(bytes("StreamTitle='Guns N' Roses - Don't Cry';StreamUrl='';\0\0")), "Guns N' Roses - Don't Cry");
  assert.equal(titleFromBlock(bytes("StreamTitle='Кино - Группа крови';")), "Кино - Группа крови");
  assert.equal(titleFromBlock(new Uint8Array([...bytes("StreamTitle='Caf"), 0xe9, ...bytes("';")])), "Café");
  assert.equal(titleFromBlock(bytes("StreamTitle=' - ';")), "");
  assert.equal(titleFromBlock(bytes("x")), "");
});

test("чтение потока: блок разорван между порциями, первый блок пуст", async () => {
  const meta = bytes("StreamTitle='A - B';");
  const len = Math.ceil(meta.length / 16);
  const block = new Uint8Array(len * 16);
  block.set(meta);
  const all = new Uint8Array([...new Array(100).fill(7), 0, ...new Array(100).fill(7), len, ...block]);
  let at = 0;
  const reader = { read: async () => (at >= all.length ? { done: true } : { done: false, value: all.slice(at, (at += 33)) }) };
  assert.equal(await readTitle(reader, 100), "A - B");
  at = all.length;
  assert.equal(await readTitle(reader, 100), "");
});

test("YouTube: адрес как в радиорубке", () => {
  assert.equal(youtubeUrl("AC/DC & Кино"), "https://www.youtube.com/results?search_query=AC%2FDC+%26+%D0%9A%D0%B8%D0%BD%D0%BE");
});

test("станции: повторы, http на https-странице, HLS", () => {
  const rows = [
    { stationuuid: "1", name: " A ", url: "http://a", tags: "x,y", countrycode: "gb" },
    { stationuuid: "1", name: "A", url: "http://a" },
    { stationuuid: "2", name: "B", url: "https://b", hls: 1 },
    { stationuuid: "3", name: "C", url_resolved: "https://c" },
    { stationuuid: "4", name: "D" },
  ];
  const all = cards(rows, { httpsOnly: false, noHls: false });
  assert.deepEqual(all.map((s) => s.uuid), ["1", "2", "3"]);
  assert.deepEqual([all[0]!.name, all[0]!.tags, all[0]!.countrycode], ["A", "x · y", "GB"]);
  assert.deepEqual(cards(rows, { httpsOnly: true, noHls: true }).map((s) => s.uuid), ["3"]);
  assert.equal(rankWaves([all], ["c"])[0]!.uuid, "3");
});

test("все подписи есть на семи языках", () => {
  for (const l of Object.keys(LANGS) as (keyof typeof LANGS)[]) assert.ok(t(l, "found", 3).includes("3"));
});

test("живой MP3 частями: только Edge и WebView2, только MP3", async () => {
  const { isMp3, needsPipe, openLive } = await import("../src/liveMp3.ts");
  assert.equal(needsPipe("Mozilla/5.0 Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0"), true);
  assert.equal(needsPipe("Mozilla/5.0 Chrome/159.0.0.0 Safari/537.36"), false);
  assert.deepEqual(["audio/mpeg", "audio/mp3", "audio/mpegurl", "audio/aac", null].map(isMp3), [true, true, false, false, false]);
  // без MediaSource (телефон, старый браузер) адрес не меняется
  assert.deepEqual({ ...(await openLive("https://a/mp3")), stop: 0 }, { uri: "https://a/mp3", piped: false, stop: 0 });
});

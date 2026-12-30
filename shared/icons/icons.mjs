/**
 * Ярлыки приложений Star Typing: один стиль, у каждого свой цвет и знак, звезда — общая.
 *   node shared/icons/icons.mjs <папка New_MyLingoStar> <папка с node_modules, где есть @playwright/test>
 * Рисует SVG в браузере и раскладывает PNG по папкам assets всех четырёх приложений.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const [lingo, tools = root] = process.argv.slice(2);
const { chromium } = createRequire(join(resolve(tools), "package.json"))("@playwright/test");

const star = (cx, cy, r, fill) => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const k = i % 2 ? r * 0.46 : r, a = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${(cx + k * Math.cos(a)).toFixed(1)},${(cy + k * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  return `<polygon points="${pts}" fill="${fill}" stroke="${fill}" stroke-width="${r * 0.16}" stroke-linejoin="round"/>`;
};
const GOLD = "#FFC93C";
const lobster = `data:image/png;base64,${readFileSync(join(here, "lobster.png")).toString("base64")}`;

/** Знак в квадрате 1024 вокруг центра 512; ink — цвет белых частей, accent — звезды. */
const marks = {
  radio: (ink, accent) => `
    <g fill="none" stroke="${ink}" stroke-linecap="round" stroke-width="62">
      <path d="M372 268a190 190 0 0 0 0 268"/><path d="M652 268a190 190 0 0 1 0 268"/>
      <path d="M268 164a337 337 0 0 0 0 476" opacity=".72"/><path d="M756 164a337 337 0 0 1 0 476" opacity=".72"/>
      <path d="M512 520 398 838M512 520l114 318M440 722h144" stroke-linejoin="round"/>
    </g>${star(512, 402, 118, accent)}`,
  reader: (ink, accent) => `
    <path d="M488 838c-92-66-196-88-318-78-22 2-38-14-38-36V424c0-20 14-36 34-38 128-12 234 12 322 76z" fill="${ink}"/>
    <path d="M536 838c92-66 196-88 318-78 22 2 38-14 38-36V424c0-20-14-36-34-38-128-12-234 12-322 76z" fill="${ink}" opacity=".86"/>
    ${star(512, 262, 138, accent)}`,
  languages: (ink, accent, hole) => `
    <path d="M300 186h424a130 130 0 0 1 130 130v252a130 130 0 0 1-130 130H506L352 838c-16 14-40 3-40-18V698h-12a130 130 0 0 1-130-130V316a130 130 0 0 1 130-130z" fill="${ink}"/>
    ${star(512, 452, 176, hole ?? accent)}`,
};
const APPS = {
  radio: { dir: join(root, "radio"), from: "#19C6FF", to: "#1740E8" },
  reader: { dir: join(root, "reader"), from: "#B657FF", to: "#5320D9" },
  player: { dir: join(root, "mobile"), from: "#2EE6B8", to: "#00705F" },
  languages: { dir: lingo && resolve(lingo), from: "#FFB21A", to: "#F2461D", accent: "#F2581D" },
};

const back = (a, r = 0) => `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a.from}"/><stop offset="1" stop-color="${a.to}"/></linearGradient>
  <radialGradient id="s" cx=".3" cy=".15" r=".8"><stop stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
  <rect width="1024" height="1024" rx="${r}" fill="url(#g)"/><rect width="1024" height="1024" rx="${r}" fill="url(#s)"/>`;
const art = (id, a) => (id === "player"
  ? `<image href="${lobster}" x="-154" y="-120" width="1332" height="1332"/>`
  : marks[id]("#FFFFFF", a.accent ?? GOLD));
const scaled = (k, body) => `<g transform="translate(${512 - 512 * k} ${512 - 512 * k}) scale(${k})">${body}</g>`;
const shadow = (body) => `<g style="filter:drop-shadow(0 14px 18px rgb(0 0 0 / .28))">${body}</g>`;
/** Одноцветный слой: система красит его сама, звезда у «Языков» — вырез. */
const mono = (id) => (id === "player"
  ? `<defs><filter id="w"><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1.6 .1 .1 .35 -.25"/></filter></defs><g filter="url(#w)"><image href="${lobster}" x="-154" y="-120" width="1332" height="1332"/></g>`
  : id === "languages"
    ? `<mask id="m"><rect width="1024" height="1024" fill="#fff"/>${star(512, 452, 176, "#000")}</mask><g mask="url(#m)">${marks.languages("#fff", "none", "none")}</g>`
    : marks[id]("#fff", "#fff"));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
async function draw(file, body, size = 1024) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="${size}" height="${size}">${body}</svg>`);
  await page.waitForFunction(() => [...document.querySelectorAll("image")].every((i) => i.getBBox().width > 0));
  await page.waitForTimeout(60);
  await page.screenshot({ path: file, omitBackground: true });
}
for (const [id, a] of Object.entries(APPS)) {
  if (!a.dir) continue;
  const to = (name) => join(a.dir, "assets", name);
  mkdirSync(join(a.dir, "assets"), { recursive: true });
  const body = shadow(art(id, a));
  await draw(to("icon.png"), back(a) + scaled(0.86, body));                 // iPhone и страница установки: углы скруглит система
  await draw(to("splash-icon.png"), back(a, 230) + scaled(0.86, body));     // заставка и вход: углы свои
  await draw(to("favicon.png"), back(a, 230) + scaled(0.94, body), 64);
  /* Android: видимая часть слоя — круг в 61 % ширины */
  const fit = id === "player" ? 0.54 : 0.62;
  await draw(to("adaptive-icon.png"), scaled(fit, body));
  await draw(to("adaptive-back.png"), back(a));
  await draw(to("adaptive-mono.png"), scaled(fit, mono(id)));
}
await browser.close();

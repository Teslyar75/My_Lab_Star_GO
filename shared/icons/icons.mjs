/**
 * Ярлыки приложений Star Typing: один стиль, у каждого свой цвет и знак, звезда — общая.
 *   node shared/icons/icons.mjs <папка New_MyLingoStar> <папка с node_modules, где есть @playwright/test>
 * Рисует SVG в браузере и раскладывает PNG по папкам assets всех четырёх приложений.
 */
import { mkdirSync } from "node:fs";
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

/** Поднятая клешня: большой палец и малый с просветом между ними; вторая — отражение. */
const claw = `<g transform="translate(262 806) rotate(-24)"><path d="M-26 132c-62-16-104-66-104-136 0-78 44-136 112-160 14 44 8 82-14 116 26-4 50-24 64-58 44 32 66 74 62 124-6 66-52 112-120 114z"/></g>`;
const mirror = (body) => `${body}<g transform="matrix(-1 0 0 1 1024 0)">${body}</g>`;
const HEAD = "M512 312c140 0 226 84 226 206 0 150-104 292-226 330-122-38-226-180-226-330 0-122 86-206 226-206z";
const MOUTH = "M386 608c80 34 172 34 252 0-6 92-60 146-126 146s-120-54-126-146z";
const CUP = `<rect x="176" y="404" width="116" height="236" rx="54"/>`;
const BAND = `<path d="M238 470C238 300 356 190 512 190s274 110 274 280" fill="none" stroke-width="58" stroke-linecap="round"/>`;
const whiskers = mirror(`<path d="M452 336C420 226 330 130 176 142" fill="none" stroke-width="30" stroke-linecap="round"/>`);
/** Омар LobStars: улыбается, в наушниках. */
const lobster = `<defs>
    <linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FF5A4E"/><stop offset="1" stop-color="#C9122B"/></linearGradient>
    <linearGradient id="pin" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FF6A58"/><stop offset="1" stop-color="#D3182F"/></linearGradient>
    <linearGradient id="cup" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#4A5568"/><stop offset="1" stop-color="#131A26"/></linearGradient></defs>
  <g stroke="#1B2433">${BAND}</g><path d="M262 420C278 300 380 216 512 216" fill="none" stroke="#5B6880" stroke-width="12" stroke-linecap="round"/>
  <g stroke="#E8323B">${whiskers}</g>
  <path d="${HEAD}" fill="url(#red)"/>
  <path d="M356 420c34-44 86-66 150-68" fill="none" stroke="#FF9A8C" stroke-width="22" stroke-linecap="round" opacity=".75"/>
  ${mirror(`<ellipse cx="350" cy="612" rx="34" ry="22" fill="#FF8A7A" opacity=".8"/>
    <ellipse cx="424" cy="506" rx="64" ry="76" fill="#fff"/><path d="M362 402c26-24 62-30 94-16" fill="none" stroke="#8E0C20" stroke-width="22" stroke-linecap="round"/>`)}
  <g fill="#131A26"><circle cx="436" cy="514" r="42"/><circle cx="588" cy="514" r="42"/></g>
  <g fill="#fff"><circle cx="452" cy="496" r="15"/><circle cx="604" cy="496" r="15"/></g>
  <path d="${MOUTH}" fill="#6B0719"/><clipPath id="in"><path d="${MOUTH}"/></clipPath>
  <g clip-path="url(#in)"><path d="M380 600c84 40 180 40 264 0v44c-84 34-180 34-264 0z" fill="#fff"/><ellipse cx="512" cy="752" rx="74" ry="46" fill="#FF6B7D"/></g>
  <g fill="url(#cup)">${mirror(CUP)}</g>
  ${mirror(`<rect x="270" y="424" width="44" height="196" rx="22" fill="#0C111A"/><rect x="204" y="468" width="16" height="108" rx="8" fill="#5CFF9D"/>`)}
  <g fill="url(#pin)">${mirror(claw)}</g>`;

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
const scaled = (k, body) => `<g transform="translate(${512 - 512 * k} ${512 - 512 * k}) scale(${k})">${body}</g>`;
const art = (id, a) => (id === "player"
  ? scaled(1.04, `<g transform="translate(0 -24)">${lobster}</g>`)
  : marks[id]("#FFFFFF", a.accent ?? GOLD));
const shadow = (body) => `<g style="filter:drop-shadow(0 14px 18px rgb(0 0 0 / .28))">${body}</g>`;
/** Одноцветный слой: система красит его сама, звезда у «Языков» — вырез. */
const mono = (id) => (id === "player"
  ? scaled(1.04, `<mask id="m"><rect width="1024" height="1024" fill="#fff"/><g fill="#000">${mirror(`<ellipse cx="424" cy="506" rx="50" ry="62"/>`)}<path d="${MOUTH}"/></g></mask>
      <g mask="url(#m)" fill="#fff" stroke="none"><g stroke="#fff">${BAND}${whiskers}</g>${mirror(CUP)}${mirror(claw)}<path d="${HEAD}"/></g>`)
  : id === "languages"
    ? `<mask id="m"><rect width="1024" height="1024" fill="#fff"/>${star(512, 452, 176, "#000")}</mask><g mask="url(#m)">${marks.languages("#fff", "none", "none")}</g>`
    : marks[id]("#fff", "#fff"));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
async function draw(file, body, size = 1024) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="${size}" height="${size}">${body}</svg>`);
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

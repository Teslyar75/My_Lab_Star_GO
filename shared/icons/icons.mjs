/**
 * Ярлыки приложений Star Typing: у каждого свой весёлый персонаж и цвет.
 *   node shared/icons/icons.mjs <папка New_MyLingoStar> <папка с node_modules, где есть @playwright/test>
 * Рисует SVG в браузере и раскладывает PNG по папкам assets всех пяти приложений.
 */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const [lingo, tools = root] = process.argv.slice(2);
const { chromium } = createRequire(join(resolve(tools), "package.json"))("@playwright/test");

const star=(cx,cy,r,f,extra="")=>`<polygon points="${Array.from({length:10},(_,i)=>{const k=i%2?r*.5:r,a=-Math.PI/2+i*Math.PI/5;return`${cx+k*Math.cos(a)},${cy+k*Math.sin(a)}`}).join(" ")}" fill="${f}" stroke="${f}" stroke-width="${r*.3}" stroke-linejoin="round" ${extra}/>`;
/** Половина рисунка и её отражение. */
const mir=b=>`${b}<g transform="matrix(-1 0 0 1 1024 0)">${b}</g>`;
/** Лицо у всех одно: глаза, брови, румянец, улыбка. */
let n = 0;
const eyes=(cy,dx=88,k=1)=>`${mir(`<ellipse cx="${512-dx}" cy="${cy}" rx="${64*k}" ry="${76*k}" fill="#fff"/>`)}<g fill="#131A26"><circle cx="${512-dx+12*k}" cy="${cy+8*k}" r="${42*k}"/><circle cx="${512+dx-12*k}" cy="${cy+8*k}" r="${42*k}"/></g><g fill="#fff"><circle cx="${512-dx+28*k}" cy="${cy-10*k}" r="${15*k}"/><circle cx="${512+dx+4*k}" cy="${cy-10*k}" r="${15*k}"/></g>`;
const brows=(y,dx,c)=>mir(`<path d="M${512-dx-60} ${y}c26-24 62-30 94-16" fill="none" stroke="${c}" stroke-width="22" stroke-linecap="round"/>`);
const cheeks=(y,dx,c)=>mir(`<ellipse cx="${512-dx}" cy="${y}" rx="36" ry="23" fill="${c}" opacity=".85"/>`);
const mouth=(y,k=1)=>{const id="c"+n++;const m=`M${512-126*k} ${y}c${80*k} ${34*k} ${172*k} ${34*k} ${252*k} 0-${6*k} ${92*k}-${60*k} ${146*k}-${126*k} ${146*k}s-${120*k}-${54*k}-${126*k}-${146*k}z`;return`<clipPath id="${id}"><path d="${m}"/></clipPath><path d="${m}" fill="#6B0719"/><g clip-path="url(#${id})"><path d="M${512-132*k} ${y-8*k}c${84*k} ${40*k} ${180*k} ${40*k} ${264*k} 0v${44*k}c-${84*k} ${34*k}-${180*k} ${34*k}-${264*k} 0z" fill="#fff"/><ellipse cx="512" cy="${y+144*k}" rx="${74*k}" ry="${46*k}" fill="#FF6B7D"/></g>`};
const lg=(id,a,b)=>`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

/** Поднятая клешня: большой палец и малый с просветом между ними; вторая — отражение. */
const claw = `<g transform="translate(262 806) rotate(-24)"><path d="M-26 132c-62-16-104-66-104-136 0-78 44-136 112-160 14 44 8 82-14 116 26-4 50-24 64-58 44 32 66 74 62 124-6 66-52 112-120 114z"/></g>`;
const HEAD = "M512 312c140 0 226 84 226 206 0 150-104 292-226 330-122-38-226-180-226-330 0-122 86-206 226-206z";
const MOUTH = "M386 608c80 34 172 34 252 0-6 92-60 146-126 146s-120-54-126-146z";
const CUP = `<rect x="176" y="404" width="116" height="236" rx="54"/>`;
const BAND = `<path d="M238 470C238 300 356 190 512 190s274 110 274 280" fill="none" stroke-width="58" stroke-linecap="round"/>`;
const whiskers = mir(`<path d="M452 336C420 226 330 130 176 142" fill="none" stroke-width="30" stroke-linecap="round"/>`);
/** Омар LobStars: улыбается, в наушниках. */
const lobster = `<defs>
    <linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FF5A4E"/><stop offset="1" stop-color="#C9122B"/></linearGradient>
    <linearGradient id="pin" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FF6A58"/><stop offset="1" stop-color="#D3182F"/></linearGradient>
    <linearGradient id="cup" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#4A5568"/><stop offset="1" stop-color="#131A26"/></linearGradient></defs>
  <g stroke="#1B2433">${BAND}</g><path d="M262 420C278 300 380 216 512 216" fill="none" stroke="#5B6880" stroke-width="12" stroke-linecap="round"/>
  <g stroke="#E8323B">${whiskers}</g>
  <path d="${HEAD}" fill="url(#red)"/>
  <path d="M356 420c34-44 86-66 150-68" fill="none" stroke="#FF9A8C" stroke-width="22" stroke-linecap="round" opacity=".75"/>
  ${mir(`<ellipse cx="350" cy="612" rx="34" ry="22" fill="#FF8A7A" opacity=".8"/>
    <ellipse cx="424" cy="506" rx="64" ry="76" fill="#fff"/><path d="M362 402c26-24 62-30 94-16" fill="none" stroke="#8E0C20" stroke-width="22" stroke-linecap="round"/>`)}
  <g fill="#131A26"><circle cx="436" cy="514" r="42"/><circle cx="588" cy="514" r="42"/></g>
  <g fill="#fff"><circle cx="452" cy="496" r="15"/><circle cx="604" cy="496" r="15"/></g>
  <path d="${MOUTH}" fill="#6B0719"/><clipPath id="in"><path d="${MOUTH}"/></clipPath>
  <g clip-path="url(#in)"><path d="M380 600c84 40 180 40 264 0v44c-84 34-180 34-264 0z" fill="#fff"/><ellipse cx="512" cy="752" rx="74" ry="46" fill="#FF6B7D"/></g>
  <g fill="url(#cup)">${mir(CUP)}</g>
  ${mir(`<rect x="270" y="424" width="44" height="196" rx="22" fill="#0C111A"/><rect x="204" y="468" width="16" height="108" rx="8" fill="#5CFF9D"/>`)}
  <g fill="url(#pin)">${mir(claw)}</g>`;

const CHARACTERS = {
  player: `<g transform="translate(0 -24)">${lobster}</g>`,
  radio: `<defs>${lg("a1","#FFD75E","#FF9A1F")}</defs>
 <path d="M660 330 770 150" stroke="#E9F1FF" stroke-width="24" stroke-linecap="round"/>${star(782,132,48,"#FFE27A")}
 <path d="M330 340c0-120 364-120 364 0" fill="none" stroke="#fff" stroke-width="40"/>
 ${mir(`<path d="M190 610c-70-10-100-70-86-130" fill="none" stroke="#FF9A1F" stroke-width="40" stroke-linecap="round"/><circle cx="104" cy="470" r="38" fill="#fff"/><rect x="330" y="836" width="96" height="56" rx="26" fill="#C96A0A"/>`)}
 <rect x="172" y="320" width="680" height="540" rx="130" fill="url(#a1)"/><rect x="222" y="368" width="580" height="376" rx="92" fill="#FFF4D6"/>
 ${eyes(500,104,.98)}${cheeks(604,206,"#FF9E8A")}${mouth(588,.92)}
 <rect x="250" y="776" width="300" height="34" rx="17" fill="#A9500A" opacity=".45"/><rect x="380" y="768" width="20" height="50" rx="10" fill="#E8323B"/><circle cx="660" cy="793" r="30" fill="#fff"/><circle cx="750" cy="793" r="30" fill="#fff"/>`,
  reader: `<defs>${lg("d1","#FFD75E","#FFAE2B")}${lg("d2","#3EE0C8","#0FA08F")}</defs>
 ${mir(`<path d="M196 640c-76-6-108-60-96-122" fill="none" stroke="#0FA08F" stroke-width="40" stroke-linecap="round"/><circle cx="100" cy="506" r="38" fill="#fff"/><rect x="336" y="850" width="96" height="58" rx="26" fill="#0B6F66"/>`)}
 <rect x="188" y="180" width="648" height="700" rx="80" fill="url(#d2)"/><path d="M250 806h586v14a60 60 0 0 1-60 60H250a37 37 0 0 1 0-74z" fill="#FFF4D6"/><path d="M276 832h540M276 856h520" stroke="#D9C79B" stroke-width="8"/>
 <path d="M188 260a80 80 0 0 1 80-80h16v640h-34c-34 0-62 20-62 54z" fill="#0B7F73"/>
 <path d="M650 180h96v196l-48-40-48 40z" fill="#FF5470"/>
 <g transform="translate(46 0)">${eyes(476,108,1)}<g fill="none" stroke="#2B1B4D" stroke-width="20"><circle cx="404" cy="476" r="98"/><circle cx="620" cy="476" r="98"/><path d="M500 462q12-14 24 0"/></g>${cheeks(620,196,"#FF9E8A")}${mouth(612,.9)}</g>`,
  courses: `<defs>${lg("o1","#FFF6E0","#FFD08A")}${lg("o2","#C9782F","#8E4A17")}</defs>
 ${mir(`<path d="M250 470c-74 60-104 210-46 330 60-14 116-60 130-130z" fill="url(#o2)"/><path d="M300 330 246 196l150 66z" fill="url(#o2)"/><rect x="380" y="884" width="92" height="50" rx="25" fill="#FF9A1F"/>`)}
 <path d="M512 250c176 0 288 116 288 316 0 206-116 344-288 344S224 772 224 566c0-200 112-316 288-316z" fill="url(#o1)"/>
 ${mir(`<circle cx="404" cy="502" r="112" fill="#fff" stroke="#E8A552" stroke-width="16"/>`)}
 ${eyes(502,104,1.02)}<path d="M478 580h68l-34 44z" fill="#FF9A1F" stroke="#FF9A1F" stroke-width="14" stroke-linejoin="round"/>${cheeks(652,196,"#FF9E8A")}${mouth(656,.84)}
 <path d="M330 300c0-40 364-40 364 0v52c-90 46-274 46-364 0z" fill="#22306B"/><path d="M512 92 880 232 512 372 144 232z" fill="#33449A" stroke="#33449A" stroke-width="22" stroke-linejoin="round"/>
 <path d="M512 232 846 250v150" fill="none" stroke="#FFD75E" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/><path d="M822 396h48l16 96h-80z" fill="#FFD75E"/><circle cx="512" cy="232" r="22" fill="#FFD75E"/>`,
  languages: `<defs>${lg("s1","#FFF07A","#FFC21A")}</defs>
 <path d="M640 96h230a84 84 0 0 1 84 84v96a84 84 0 0 1-84 84h-52l-70 84-6-84h-102a84 84 0 0 1-84-84v-96a84 84 0 0 1 84-84z" fill="#fff"/><text x="755" y="272" font-family="Arial Black,Arial" font-weight="900" font-size="128" text-anchor="middle" fill="#F0431C">Hi!</text>
 <g transform="translate(-40 60)">${star(512,540,330,"url(#s1)")}${eyes(478,92,.98)}${brows(372,88,"#C97A00")}${cheeks(584,176,"#FF9A6A")}${mouth(572,.88)}</g>`,
};
/** Одноцветный слой Android: система красит его сама, глаза и рот — вырезы. */
const holes = (cy, dx, my, k = 1) => `<g fill="#000">${mir(`<ellipse cx="${512 - dx}" cy="${cy}" rx="50" ry="60"/>`)}<path d="M${512 - 126 * k} ${my}c${80 * k} ${34 * k} ${172 * k} ${34 * k} ${252 * k} 0-${6 * k} ${92 * k}-${60 * k} ${146 * k}-${126 * k} ${146 * k}s-${120 * k}-${54 * k}-${126 * k}-${146 * k}z"/></g>`;
const cut = (black, white) => `<mask id="m"><rect width="1024" height="1024" fill="#fff"/>${black}</mask><g mask="url(#m)" fill="#fff" stroke="none">${white}</g>`;
const arm = (d) => mir(`<path d="${d}" fill="none" stroke="#fff" stroke-width="40" stroke-linecap="round"/>`);
const BUBBLE = "M640 96h230a84 84 0 0 1 84 84v96a84 84 0 0 1-84 84h-52l-70 84-6-84h-102a84 84 0 0 1-84-84v-96a84 84 0 0 1 84-84z";
const MONO = {
  player: cut(holes(506, 88, 608), `<g stroke="#fff">${BAND}${whiskers}</g>${mir(CUP)}${mir(claw)}<path d="${HEAD}"/>`),
  radio: cut(holes(500, 104, 588, 0.92), `${arm("M190 610c-70-10-100-70-86-130")}<path d="M660 330 770 150" stroke="#fff" stroke-width="24"/>${star(782, 132, 48, "#fff")}<path d="M330 340c0-120 364-120 364 0" fill="none" stroke="#fff" stroke-width="40"/><rect x="172" y="320" width="680" height="540" rx="130"/>`),
  reader: cut(`<g transform="translate(46 0)">${holes(476, 108, 612, 0.9)}</g><path d="M284 180v626M250 806h586" stroke="#000" stroke-width="18"/>`, `${arm("M196 640c-76-6-108-60-96-122")}<rect x="188" y="180" width="648" height="700" rx="80"/>`),
  courses: cut(`${holes(502, 104, 656, 0.84)}<path d="M330 372c90 46 274 46 364 0" fill="none" stroke="#000" stroke-width="20"/>`, `${mir(`<path d="M250 470c-74 60-104 210-46 330 60-14 116-60 130-130z"/>`)}<path d="M512 250c176 0 288 116 288 316 0 206-116 344-288 344S224 772 224 566c0-200 112-316 288-316z"/><path d="M330 300v52c90 46 274 46 364 0v-52z"/><path d="M512 92 880 232 512 372 144 232z" stroke="#fff" stroke-width="22" stroke-linejoin="round"/><path d="M846 250v150" stroke="#fff" stroke-width="18"/><path d="M822 396h48l16 96h-80z"/>`),
  languages: `${cut(`<g transform="translate(-40 60)">${holes(478, 92, 572, 0.88)}</g><path d="${BUBBLE}" fill="#000" stroke="#000" stroke-width="44"/>`, `<g transform="translate(-40 60)">${star(512, 540, 330, "#fff")}</g>`)}<path d="${BUBBLE}" fill="#fff"/>`,
};
const APPS = {
  radio: { dir: join(root, "radio"), from: "#3FD0FF", to: "#1B46E6" },
  reader: { dir: join(root, "reader"), from: "#C46BFF", to: "#5B22DD" },
  player: { dir: join(root, "mobile"), from: "#2EE6B8", to: "#00705F" },
  courses: { dir: join(root, "courses"), from: "#FF6F9C", to: "#C81E5B" },
  languages: { dir: lingo && resolve(lingo), from: "#FFC02E", to: "#F0431C" },
};

const back = (a, r = 0) => `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a.from}"/><stop offset="1" stop-color="${a.to}"/></linearGradient>
  <radialGradient id="s" cx=".3" cy=".15" r=".8"><stop stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
  <rect width="1024" height="1024" rx="${r}" fill="url(#g)"/><rect width="1024" height="1024" rx="${r}" fill="url(#s)"/>`;
const scaled = (k, body) => `<g transform="translate(${512 - 512 * k} ${512 - 512 * k}) scale(${k})">${body}</g>`;
const shadow = (body) => `<g style="filter:drop-shadow(0 14px 18px rgb(0 0 0 / .28))">${body}</g>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
async function draw(file, body, size = 1024) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="${size}" height="${size}">${body}</svg>`);
  await page.waitForTimeout(60);
  await page.screenshot({ path: file, omitBackground: true });
}
for (const [id, a] of Object.entries(APPS)) {
  if (!a.dir || (process.env.ONLY && process.env.ONLY !== id)) continue;
  const to = (name) => join(a.dir, "assets", name);
  mkdirSync(join(a.dir, "assets"), { recursive: true });
  const body = shadow(CHARACTERS[id]);
  await draw(to("icon.png"), back(a) + scaled(0.86, body));                 // iPhone и страница установки: углы скруглит система
  await draw(to("splash-icon.png"), back(a, 230) + scaled(0.86, body));     // заставка и вход: углы свои
  await draw(to("favicon.png"), back(a, 230) + scaled(0.94, body), 64);
  /* Android: видимая часть слоя — круг в 61 % ширины */
  const fit = 0.57;
  await draw(to("adaptive-icon.png"), scaled(fit, body));
  await draw(to("adaptive-back.png"), back(a));
  await draw(to("adaptive-mono.png"), scaled(fit, MONO[id]));
}
await browser.close();

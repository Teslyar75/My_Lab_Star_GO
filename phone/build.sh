#!/usr/bin/env bash
# Страница «на телефон»: phone/build.sh <куда> <папка New_MyLingoStar> [начало адреса, по умолчанию /]
# Каждое приложение получает манифест и значок: на iPhone его добавляют на экран «Домой».
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd); mkdir -p "$1/icons"; out=$(cd "$1" && pwd); lang=$(cd "$2" && pwd); base=${3:-/}
export MSYS_NO_PATHCONV=1
BASE="$base" bash "$root/build-modules.sh" "$out"
cd "$lang"
[ -d node_modules ] || npm ci --no-audit --no-fund
rm -rf dist-phone
# без адреса сервера приложение само попросит его на экране входа
if [ -n "${LANG_API:-}" ]; then export EXPO_PUBLIC_API_URL="$LANG_API"; else unset EXPO_PUBLIC_API_URL; fi
MYLINGO_MODULE_BASE_URL="${base}languages-module" CI=1 \
  npx expo export --platform web --output-dir dist-phone
rm -rf "$out/languages-module"; mv dist-phone "$out/languages-module"
cp "$root/phone/index.html" "$out/"
cp "$root/radio/assets/icon.png" "$out/icons/radio.png"
cp "$root/mobile/assets/icon.png" "$out/icons/player.png"
cp "$root/reader/assets/icon.png" "$out/icons/reader.png"
cp "$root/courses/assets/icon.png" "$out/icons/courses.png"
cp "$lang/assets/icon.png" "$out/icons/languages.png"
touch "$out/.nojekyll"
cd "$out"
node - "$base" <<'JS'
const fs = require("fs");
const [base] = process.argv.slice(2);
for (const [id, name, color] of [["radio", "Star Radio", "#03060C"], ["player", "LobStars", "#060913"], ["reader", "Star Reader", "#03060C"], ["courses", "Star Courses", "#03060C"], ["languages", "MyLingoStar", "#ffffff"]]) {
  const dir = `${id}-module`;
  const at = `${base}${id}-module/`;
  const icon = `${base}icons/${id}.png`;
  fs.writeFileSync(`${dir}/manifest.webmanifest`, JSON.stringify({
    name, short_name: name, start_url: at, scope: at, display: "standalone", background_color: color, theme_color: color,
    icons: [{ src: icon, sizes: "1024x1024", type: "image/png", purpose: "any" }, { src: icon, sizes: "1024x1024", type: "image/png", purpose: "maskable" }],
  }));
  const file = `${dir}/index.html`;
  const html = fs.readFileSync(file, "utf8").replace("</head>",
    `<link rel="manifest" href="${at}manifest.webmanifest"><link rel="apple-touch-icon" href="${icon}">` +
    `<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${name}">` +
    `<meta name="theme-color" content="${color}"></head>`);
  fs.writeFileSync(file, html);
  fs.writeFileSync(`${dir}/404.html`, html);
}
JS

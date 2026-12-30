#!/usr/bin/env bash
# Веб-сборки модулей Star Typing: радио и проигрыватель «Радиорубки», читалка «Скорочтения», справочник «Курсов».
#   ./build-modules.sh <папка>            → <папка>/radio-module, player-module, reader-module и courses-module (адреса /radio-module/ и т. д.)
#   BASE=/repo/ ./build-modules.sh <папка> → то же с другим началом адреса (страница для телефона)
set -euo pipefail
out=$(mkdir -p "$1" && cd "$1" && pwd); here=$(cd "$(dirname "$0")" && pwd); base=${BASE:-/}
build() {
  local app=$1 name=$2
  cd "$here/$app"
  [ -d node_modules ] || npm ci --no-audit --no-fund
  rm -rf dist-module
  MSYS_NO_PATHCONV=1 MODULE_BASE_URL="$base$name" CI=1 npx expo export --platform web --output-dir dist-module
  grep -q "src=\"$base$name/_expo/" dist-module/index.html
  rm -f dist-module/metadata.json
  # Шрифт значков лежит в node_modules/…/vendor/…: первую папку не хранят репозитории (.gitignore),
  # вторую выбрасывает Go, когда скачивает ядро как модуль. Кладём эти файлы в простую папку assets/libs.
  if [ -d dist-module/assets/node_modules ]; then
    mkdir -p dist-module/assets/libs
    find dist-module/assets/node_modules -type f | while read -r f; do
      [ ! -e "dist-module/assets/libs/$(basename "$f")" ] || { echo "два файла с именем $(basename "$f")" >&2; exit 1; }
      mv "$f" dist-module/assets/libs/
    done
    rm -rf dist-module/assets/node_modules
    grep -rl "assets/node_modules/" dist-module/_expo | xargs -r sed -i -E "s#$name/assets/node_modules/[^\"']*/([^/\"']+)#$name/assets/libs/\\1#g"
  fi
  [ -z "$(find dist-module -type d \( -name vendor -o -name node_modules \))" ]
  # тонкая полоса прокрутки: в окне программы системная белая режет глаз
  sed -i 's#</head>#<style>*{scrollbar-width:thin;scrollbar-color:\#8886 transparent}</style></head>#' dist-module/index.html
  ! grep -rq "$name/assets/node_modules/" dist-module
  rm -rf "$out/$name"
  cp -r dist-module "$out/$name"
}
build radio radio-module & a=$!
build mobile player-module & b=$!
wait $a; wait $b
build reader reader-module & a=$!
build courses courses-module & b=$!
wait $a; wait $b

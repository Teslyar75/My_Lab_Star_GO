#!/usr/bin/env bash
# Веб-сборки модулей Star Typing: радио и проигрыватель «Радиорубки», читалка «Скорочтения».
#   ./build-modules.sh <папка>            → <папка>/radio-module, player-module и reader-module (адреса /radio-module/ и т. д.)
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
  # Папку node_modules репозитории программ не хранят (.gitignore), а в ней шрифт значков.
  if [ -d dist-module/assets/node_modules ]; then
    mv dist-module/assets/node_modules dist-module/assets/vendor
    grep -rl "assets/node_modules/" dist-module/_expo | xargs -r sed -i "s#$name/assets/node_modules/#$name/assets/vendor/#g"
  fi
  # тонкая полоса прокрутки: в окне программы системная белая режет глаз
  sed -i 's#</head>#<style>*{scrollbar-width:thin;scrollbar-color:\#8886 transparent}</style></head>#' dist-module/index.html
  ! grep -rq "$name/assets/node_modules/" dist-module
  rm -rf "$out/$name"
  cp -r dist-module "$out/$name"
}
build radio radio-module & a=$!
build mobile player-module & b=$!
wait $a; wait $b
build reader reader-module

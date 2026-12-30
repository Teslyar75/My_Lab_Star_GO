#!/usr/bin/env bash
# Разложить общий модуль аккаунта и «Поделиться» по приложениям.
set -euo pipefail
cd "$(dirname "$0")/.."
for app in radio mobile reader courses; do
  mkdir -p "$app/src" "$app/tests"
  rm -rf "$app/src/star"
  cp -r shared/star "$app/src/star"
  cp shared/star.test.ts "$app/tests/star.test.ts"
done
if [ -n "${1:-}" ]; then
  mkdir -p "$1/src/star"
  cp shared/star/{api.ts,parts.tsx,texts.ts,qr.json,desktop.json} "$1/src/star/"
fi

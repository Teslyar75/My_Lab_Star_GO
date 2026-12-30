# Общий модуль приложений

`star/` — окна «Аккаунт Star Typing» и «Поделиться приложением» для радио, проигрывателя, читалки и справочника по курсам.
Правьте файлы здесь и запускайте `bash shared/sync.sh`: он копирует их в `*/src/star`. Тест в каждом приложении следит, что копии не разошлись.

- Адрес сервера в сборку кладёт `EXPO_PUBLIC_STAR_TYPING_URL` (в GitHub — переменная репозитория `STAR_TYPING_URL`). Без неё окно само не открывается, а адрес вводят в нём вручную.
- `qr.json` — копия `stamina/mobile_module/phone_apps.json` из My_Stamina.
- `desktop.json` — QR-код страницы Star Typing для компьютера.
- В «Всех приложениях» у каждой строки свой QR-код: приложением делятся с экрана.
- Внутри Star Typing нет только «Аккаунта», пилот уже известен. «Все приложения» и «Поделиться» есть и там.
- MyLingoStar (New_MyLingoStar) берёт отсюда `api.ts`, `parts.tsx`, `texts.ts` и `qr.json`: `bash shared/sync.sh <папка New_MyLingoStar>`. Вход там свой, поэтому `store.ts` и `StarWindows.tsx` не нужны.

`icons/` — ярлыки всех пяти приложений, у каждого свой персонаж. Рисует `icons.mjs` (SVG → PNG): `node shared/icons/icons.mjs <папка New_MyLingoStar> <папка, где установлен @playwright/test>`. Кладёт в `assets` каждого приложения `icon.png` (iPhone и страница установки), `adaptive-*.png` (слои Android: знак, фон, одноцветный), `splash-icon.png` и `favicon.png`.

# My_Lab_Star_GO (LobStars Backend on Go)

Бэкенд на **Go (Golang)** для музыкального сервиса **LobStars** — переписанная и улучшенная версия `Spotify_copy` с единым API-контрактом (`api/openapi.yaml`) для новой веб-версии (`Web_My_Lab_Star_GO`) и мобильного приложения на React Native + Expo (`mobile/`).

Поддерживает **два режима базы данных**:
- **SQLite без Docker (по умолчанию)** — чистый Go (`modernc.org/sqlite`, `CGO_ENABLED=0`), нулевая настройка и минимальное потребление ОЗУ (отлично подходит для ноутбука с 8 ГБ RAM).
- **PostgreSQL 16 + Docker Compose** — для продакшена и серверного развёртывания.

---

## Запуск без Docker (за 1 минуту)

Не нужен ни Docker, ни PostgreSQL, ни компилятор C — достаточно установленного **Go 1.24+**.

### Windows (в один клик)
Запустите двойным кликом `run-local.bat` или в PowerShell:
```powershell
.
un-local.ps1
```
Скрипт автоматически создаст файл базы `.datamy_lab_star.db`, применит миграции (включая 15 пресетных тем), загрузит демо-данные (`test@example.com` / `test123`, 4 альбома, 18 треков, плейлист «My Favorite Songs») и поднимет сервер на `http://localhost:8080`.

### Ручной запуск (Windows / Linux / macOS)
```bash
go run ./cmd/seed   # один раз: создаёт SQLite-базу и демо-данные
go run ./cmd/api    # запускает API на http://localhost:8080
```

### Опционально: всё из одного бинарника (`WEB_DIST_DIR`)
Если указать путь к собранному фронтенду в `WEB_DIST_DIR` (например, `WEB_DIST_DIR=../Web_My_Lab_Star_GO/dist`), Go-сервер будет сам раздавать веб-приложение (SPA fallback) на том же порту `http://localhost:8080`.

Проверка здоровья: `GET http://localhost:8080/health` → `{"db":"sqlite","service":"my-lab-star-go","status":"ok"}`.

---

## Запуск через Docker Compose (PostgreSQL 16)

```bash
cp .env.example .env
docker compose up -d --build
```

Заполнение PostgreSQL демо-данными:
```bash
docker compose exec api /app/seed
```

---

## Архитектура и возможности

- **Язык и роутер:** Go 1.24+, `chi/v5`, CORS, структурированный JSON.
- **База данных (Dual-DB):** `database/sql` + авто-ребинд плейсхолдеров (`?` / `$1`), встроенные SQL-миграции `goose` для `sqlite` и `postgres` (применяются автоматически при старте API). В SQLite включены `WAL` и `PRAGMA foreign_keys = ON`.
- **Авторизация:** JWT HS256 (access `30m` / refresh `7d`), пароли `bcrypt`, OAuth2 (Google и GitHub), права администратора через `ADMIN_EMAILS`.
- **Медиа и стриминг:** интерфейс `internal/storage.Storage` (локальная папка `MEDIA_DIR`, готов к замене на S3), раздача `GET /media/*` через `http.ServeContent` с полной поддержкой HTTP `Range` / `206 Partial Content`.
- **15 тем и редактор баннеров:** все 15 пресетных тем LobStars в миграциях, 4 слота баннеров (`home`, `search`, `library`, `player`), автоматическая обрезка до `1200×400` в **WebP** на чистом Go (без CGO), извлечение доминантного акцентного цвета для кастомных скинов, защита темы «Стандартный» от редактирования.
- **Серверная библиотека:** таблицы `liked_tracks` и `saved_albums` для синхронизации лайков и альбомов между вебом и телефоном.
- **Jamendo и рекомендации:** поиск, импорт (админ), `/api/jamendo/discover` с тегами под активный скин и ротацией `jamendo_shown`; рекомендации по истории прослушиваний с 5-минутным in-memory кэшем.

## Переменные окружения

| Переменная | Назначение | По умолчанию |
|---|---|---|
| `DB_DRIVER` | Драйвер БД: `sqlite` или `postgres` (автоопределение по `DATABASE_URL`) | `sqlite` |
| `SQLITE_PATH` | Путь к файлу SQLite | `./data/my_lab_star.db` |
| `DATABASE_URL` | Строка подключения PostgreSQL 16 (для `postgres`) | — |
| `WEB_DIST_DIR` | Папка собранного веб-фронтенда для раздачи из одного бинарника | — |
| `PORT` | Порт HTTP-сервера | `8080` |
| `JWT_SECRET` | Секрет подписи JWT HS256 | `dev-secret-change-in-production` |
| `ADMIN_EMAILS` | Email администраторов через запятую | `admin@example.com,test@example.com` |
| `MEDIA_DIR` | Каталог хранения медиафайлов | `./media` |
| `CORS_ORIGINS` | Разрешённые origin (веб, Expo) | `http://localhost:5173,http://localhost:3000,http://localhost:8081` |
| `JAMENDO_CLIENT_ID` | Client ID для Jamendo API | — |

## Тестирование и кросс-компиляция под Windows

```bash
go vet ./...
go test -v -race ./...
# Сборка автономного Windows .exe без CGO:
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -o my-lab-star-api.exe ./cmd/api
```

## Мобильное радио, читалка, модули Star Typing и приложения для телефона

| Папка | Что это |
|---|---|
| `mobile/` | проигрыватель LobStars: приложение и модуль «Радиорубки» Star Typing |
| `radio/` | мобильное радио Star Typing: приложение и модуль |
| `reader/` | мобильная читалка со скорочтением: приложение и модуль |
| `courses/` | справочник по курсам Star Typing: теория, шпаргалки, словарик; приложение и модуль |
| `phone/` | страница установки на телефон |

- `./build-modules.sh <папка>` собирает `radio-module`, `player-module`, `reader-module` и `courses-module` для Star Typing (десктоп, сайт, GO).
- `.github/workflows/phone-apps.yml` собирает пять APK (радио, проигрыватель, читалка, справочник, MyLingoStar) в выпуск `phone-apps` и публикует страницу установки. Нужно один раз включить *Settings → Pages → Source: GitHub Actions*.
- Переменная репозитория `STAR_TYPING_URL` — адрес сервера Star Typing для приложения языков. Без неё адрес вводят на экране входа.
- Читалка переводит слова на язык интерфейса: внутри Star Typing — через программу (`/api/reader/word-tr-batch`), на телефоне — через Google Translate. По умолчанию выключено; пока включено, слова книги уходят в сервис перевода.
- Статьи справочника правят в My_Stamina (`stamina/lounge/courses`), сюда их кладёт `python tools/build_handbook.py <путь>/courses/src/data/handbook.json` оттуда.
- APK подписаны стандартным ключом шаблона Expo: для магазинов приложений нужен свой ключ.

### Ключ Jamendo

Слушатель может подключить свой Client ID: «Главная» → «Свой доступ к Jamendo». Общий ключ — запасной; сборка с пустым
`EXPO_PUBLIC_JAMENDO_CLIENT_ID` требует свой. По [условиям Jamendo](https://devportal.jamendo.com/api_terms_of_use) API бесплатен
только для некоммерческого использования.

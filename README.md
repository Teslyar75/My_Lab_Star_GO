# My_Lab_Star_GO (LobStars Backend on Go)

Бэкенд на **Go (Golang)** для музыкального сервиса **LobStars** — переписанная и улучшенная версия `Spotify_copy` с единым API-контрактом (`api/openapi.yaml`) для новой веб-версии (`Web_My_Lab_Star_GO`) и мобильного приложения на React Native + Expo (`mobile/`).

## Архитектура и стек

- **Язык и роутер:** Go 1.24+, `chi/v5`, CORS, структурированный JSON.
- **База данных:** PostgreSQL 16, драйвер `pgx/v5/pgxpool`, встроенные SQL-миграции `goose` (применяются автоматически при старте API).
- **Авторизация:** JWT HS256 (access `30m` / refresh `7d`), пароли `bcrypt`, OAuth2 (Google и GitHub), права администратора через `ADMIN_EMAILS`.
- **Медиа и стриминг:** интерфейс `internal/storage.Storage` (локальный том `MEDIA_DIR`, готов к замене на S3), раздача `GET /media/*` через `http.ServeContent` с полной поддержкой HTTP `Range` / `206 Partial Content`.
- **Темы и баннеры:** 15 встроенных пресетных тем LobStars в SQL-миграции, 4 слота баннеров (`home`, `search`, `library`, `player`), автоматическая обрезка по центру до `1200×400` и кодирование в **WebP** на чистом Go (без CGO), извлечение доминантного акцентного цвета для пользовательских скинов, защита скина «Стандартный» от редактирования.
- **Серверная библиотека (новое в v1):** таблицы `liked_tracks` и `saved_albums` для синхронизации лайков и сохранённых альбомов между вебом и телефоном.
- **Jamendo:** поиск, импорт в каталог (админ) и блок рекомендаций `/api/jamendo/discover` с подбором тегов под активный скин и ротацией через `jamendo_shown`.
- **Рекомендации:** подбор треков по любимым исполнителям из `listening_history` (исключая уже прослушанные) с кэшированием в памяти на 5 минут.

## Структура проекта

```
├── api/openapi.yaml         # Полная спецификация OpenAPI 3.0 для веба и мобильного
├── cmd/
│   ├── api/main.go          # Точка входа HTTP-сервера (+ авто-миграции)
│   └── seed/main.go         # Загрузка демо-данных (test@example.com / test123, 4 альбома, 18 треков, плейлист)
├── migrations/              # SQL-миграции goose (встроены в бинарник через embed)
└── internal/
    ├── config/              # Конфигурация из переменных окружения
    ├── db/                  # Подключение pgxpool и запуск миграций
    ├── storage/             # Интерфейс Storage + локальное хранилище
    ├── http/                # Роутер chi и middleware (auth, admin, CORS, logging)
    ├── auth/                # JWT, bcrypt, register/login/refresh/me, Google & GitHub OAuth
    ├── users/               # Профиль пользователя (/api/users/me)
    ├── tracks/              # Треки, жанры, featured/made-for-you/trending, админ CRUD
    ├── albums/              # Альбомы + треки, админ CRUD
    ├── playlists/           # Плейлисты и управление треками
    ├── library/             # Серверные лайки и сохранённые альбомы
    ├── player/              # История прослушиваний и счётчик воспроизведений
    ├── search/              # Поиск по трекам, альбомам и исполнителям (ILIKE)
    ├── recommendations/     # Рекомендации + 5-минутный in-memory кэш
    ├── skins/               # 15 пресетных тем, редактор 4 баннеров, кастомные скины
    ├── jamendo/             # Интеграция Jamendo + теги под скины
    └── media/               # Обрезка 1200×400 WebP, извлечение цветов, upload, Range-стриминг
```

## Переменные окружения

Скопируйте `.env.example` в `.env` и при необходимости обновите значения:

| Переменная | Назначение | Значение по умолчанию |
|---|---|---|
| `PORT` | Порт HTTP-сервера | `8080` |
| `DATABASE_URL` | Строка подключения PostgreSQL 16 | `postgres://lobstars:lobstars@localhost:5432/lobstars?sslmode=disable` |
| `JWT_SECRET` | Секрет подписи JWT HS256 | `dev-secret-change-in-production` |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | Время жизни токенов | `30m` / `168h` |
| `ADMIN_EMAILS` | Список email администраторов через запятую | `admin@example.com,test@example.com` |
| `MEDIA_DIR` | Каталог хранения медиафайлов | `./media` |
| `CORS_ORIGINS` | Разрешённые origin (веб, Expo) | `http://localhost:5173,http://localhost:3000,http://localhost:8081` |
| `JAMENDO_CLIENT_ID` | Client ID для Jamendo API | — |
| `GOOGLE_CLIENT_ID` / `SECRET` | Google OAuth2 (опционально) | — |
| `GITHUB_CLIENT_ID` / `SECRET` | GitHub OAuth2 (опционально) | — |

## Запуск через Docker Compose

```bash
cp .env.example .env
docker compose up -d --build
```

Заполнение базы демо-данными (пользователь `test@example.com` / `test123`, 4 альбома, 18 треков и плейлист «My Favorite Songs»):

```bash
docker compose exec api /app/seed
```

Проверка здоровья сервера: `GET http://localhost:8080/health`.

## Локальный запуск (Go)

```bash
go mod tidy
go test -v ./...
go run ./cmd/api
# В отдельном терминале — загрузка демо-данных:
go run ./cmd/seed
```

## Основные эндпоинты API

- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/auth/google`, `GET /api/auth/github`
- **Users:** `GET/PUT /api/users/me`
- **Songs:** `GET /api/songs`, `/featured`, `/made-for-you`, `/trending`, `/browse-by-genre`, `GET /{id}`, Admin `POST/PUT/DELETE`
- **Albums:** `GET /api/albums`, `GET /api/albums/{id}`, Admin `POST/PUT/DELETE`
- **Playlists:** `GET /api/playlists`, `GET /api/playlists/me`, `GET/POST/PUT/DELETE /api/playlists/{id}`, `POST /api/playlists/{id}/tracks`, `DELETE /api/playlists/{id}/tracks/{track_id}`
- **Library (sync):** `GET/POST/DELETE /api/library/likes`, `GET/POST/DELETE /api/library/albums`
- **Player & Search & Recs:** `POST /api/player/play`, `GET /api/player/history`, `GET /api/search?q=...`, `GET /api/recommendations`
- **Skins:** `GET /api/skins/presets`, `GET /api/skins`, `GET /api/skins/active`, `POST /api/skins/{id}/activate`, `GET/POST/DELETE /api/skins/{id}/banners/{slot}`, `POST /api/skins/create-custom`, `DELETE /api/skins/{id}`
- **Jamendo:** `GET /api/jamendo/search`, `GET /api/jamendo/discover`, Admin `POST /api/jamendo/import`
- **Media:** Admin `POST /api/upload/image`, `POST /api/upload/audio`, стриминг `GET /media/*` с поддержкой `Range`.

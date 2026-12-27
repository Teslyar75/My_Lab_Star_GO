$ErrorActionPreference = "Stop"

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "  My_Lab_Star_GO (LobStars) - Запуск без Docker" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan

if (-not (Get-Command go -ErrorAction SilentlyContinue)) {
    Write-Host "[ОШИБКА] Go не найден в PATH. Установите Go 1.24+ с https://go.dev/dl/" -ForegroundColor Red
    exit 1
}

if (-not $env:DB_DRIVER)    { $env:DB_DRIVER = "sqlite" }
if (-not $env:SQLITE_PATH)  { $env:SQLITE_PATH = ".datamy_lab_star.db" }
if (-not $env:MEDIA_DIR)    { $env:MEDIA_DIR = ".media" }
if (-not $env:PORT)         { $env:PORT = "8080" }
if (-not $env:ADMIN_EMAILS) { $env:ADMIN_EMAILS = "admin@example.com,test@example.com" }

if (-not (Test-Path $env:SQLITE_PATH)) {
    Write-Host "Первичная инициализация SQLite и загрузка демо-данных..." -ForegroundColor Yellow
    go run ./cmd/seed
}

Write-Host "Запуск API на http://localhost:$($env:PORT) (БД: $($env:DB_DRIVER), файл: $($env:SQLITE_PATH))..." -ForegroundColor Green
go run ./cmd/api

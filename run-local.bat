@echo off
setlocal
chcp 65001 >nul

echo ================================================
echo   My_Lab_Star_GO (LobStars) - Запуск без Docker
echo ================================================

where go >nul 2>nul
if errorlevel 1 (
    echo [ОШИБКА] Go не найден в PATH. Установите Go 1.24+ с https://go.dev/dl/
    pause
    exit /b 1
)

if "%DB_DRIVER%"=="" set DB_DRIVER=sqlite
if "%SQLITE_PATH%"=="" set SQLITE_PATH=.datamy_lab_star.db
if "%MEDIA_DIR%"=="" set MEDIA_DIR=.media
if "%PORT%"=="" set PORT=8080
if "%ADMIN_EMAILS%"=="" set ADMIN_EMAILS=admin@example.com,test@example.com

if not exist "%SQLITE_PATH%" (
    echo Первичная инициализация базы SQLite и загрузка демо-данных...
    go run ./cmd/seed
    if errorlevel 1 (
        echo [ОШИБКА] Не удалось выполнить seed.
        pause
        exit /b 1
    )
)

echo Запуск API на http://localhost:%PORT% (БД: %DB_DRIVER%, файл: %SQLITE_PATH%)...
go run ./cmd/api
pause

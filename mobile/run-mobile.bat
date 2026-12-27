@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ==================================================
echo   LobStars (My_Lab_Star_GO) — Мобильное приложение
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ОШИБКА] Node.js не найден. Установите Node.js LTS с https://nodejs.org/
    pause
    exit /b 1
)

if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
        echo Создан файл .env из .env.example.
        echo При необходимости укажите IP вашего ПК в .env или прямо на экране входа в приложении.
        echo.
    )
)

if not exist "node_modules" (
    echo Устанавливаю зависимости npm...
    call npm install
    if errorlevel 1 (
        echo [ОШИБКА] Не удалось установить зависимости.
        pause
        exit /b 1
    )
)

echo Запускаю Expo (отсканируйте QR-код в приложении Expo Go на телефоне)...
echo Убедитесь, что Go-бэкенд запущен через run-local.bat и телефон в той же сети Wi-Fi.
echo.
call npx expo start
pause

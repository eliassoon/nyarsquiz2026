@echo off
setlocal
cd /d "%~dp0"
echo Nyarsquiz
echo Oppna http://127.0.0.1:8765/ i webblasaren.
echo Lamna det har fonstret oppet under quizet.
echo.
where node >nul 2>nul
if not errorlevel 1 (
    node server.mjs
    goto end
)
where py >nul 2>nul
if not errorlevel 1 (
    py -3 -m http.server 8765 --bind 127.0.0.1 --directory public
    goto end
)
where python >nul 2>nul
if not errorlevel 1 (
    python -m http.server 8765 --bind 127.0.0.1 --directory public
    goto end
)
echo Node.js eller Python behovs for att starta den lokala filservern.
:end
echo.
pause
